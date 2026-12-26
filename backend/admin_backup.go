package main

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

const maxBackupUpload = 512 << 20

var backupRestoreMu sync.Mutex
var backupNamePattern = regexp.MustCompile(`^pre-restore-[0-9]{8}-[0-9]{6}-[0-9]{9}\.dump$`)
var backupTokenMu sync.Mutex
var backupTokens = map[string]backupDownloadToken{}

type backupDownloadToken struct {
	name      string
	expiresAt time.Time
}

func backupDirectory() string {
	if dir := os.Getenv("BACKUP_DIR"); dir != "" {
		return dir
	}
	return "/var/lib/pos/backups"
}

func databaseToolEnv(database string) ([]string, error) {
	config, err := pgx.ParseConfig(os.Getenv("DATABASE_URL"))
	if err != nil {
		return nil, fmt.Errorf("invalid database configuration: %w", err)
	}
	env := []string{
		"PGHOST=" + config.Host,
		fmt.Sprintf("PGPORT=%d", config.Port),
		"PGUSER=" + config.User,
		"PGPASSWORD=" + config.Password,
		"PGDATABASE=" + database,
	}
	if parsed, parseErr := url.Parse(os.Getenv("DATABASE_URL")); parseErr == nil {
		if sslMode := parsed.Query().Get("sslmode"); sslMode != "" {
			env = append(env, "PGSSLMODE="+sslMode)
		}
	}
	return env, nil
}

func createDatabaseDump(ctx context.Context, database, outputPath string) error {
	env, err := databaseToolEnv(database)
	if err != nil {
		return err
	}
	command := exec.CommandContext(ctx, "pg_dump", "--format=custom", "--no-owner", "--no-privileges", "--file", outputPath)
	command.Env = append(os.Environ(), env...)
	if output, err := command.CombinedOutput(); err != nil {
		return fmt.Errorf("pg_dump failed: %s", strings.TrimSpace(string(output)))
	}
	return nil
}

func adminBackupRoutes(mux *http.ServeMux, db *pgxpool.Pool) {
	guard := func(handler http.HandlerFunc) http.HandlerFunc {
		return authMiddleware(db, "users.manage", handler)
	}
	mux.HandleFunc("GET /api/admin/backups/download", guard(func(w http.ResponseWriter, r *http.Request) {
		backupRestoreMu.Lock()
		defer backupRestoreMu.Unlock()
		if err := os.MkdirAll(backupDirectory(), 0700); err != nil {
			respond(w, 500, map[string]string{"error": "No se pudo preparar el almacenamiento de respaldos"})
			return
		}
		name := "respaldo-" + time.Now().Format("20060102-150405-000000000") + ".dump"
		path := filepath.Join(backupDirectory(), name)
		defer os.Remove(path)
		if err := createDatabaseDump(r.Context(), "pos", path); err != nil {
			_ = os.Remove(path)
			respond(w, 500, map[string]string{"error": "No se pudo generar el respaldo"})
			return
		}
		actor := r.Context().Value(userKey).(Identity)
		audit(r.Context(), db, actor.ID, "backup.download", name)
		w.Header().Set("Content-Type", "application/octet-stream")
		w.Header().Set("Content-Disposition", fmt.Sprintf("attachment; filename=%q", name))
		w.Header().Set("Cache-Control", "no-store")
		http.ServeFile(w, r, path)
	}))

	downloadSafetyBackup := func(w http.ResponseWriter, r *http.Request) {
		name := r.PathValue("name")
		if !backupNamePattern.MatchString(name) {
			http.NotFound(w, r)
			return
		}
		path := filepath.Join(backupDirectory(), name)
		if _, err := os.Stat(path); err != nil {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "application/octet-stream")
		w.Header().Set("Content-Disposition", fmt.Sprintf("attachment; filename=%q", name))
		w.Header().Set("Cache-Control", "no-store")
		http.ServeFile(w, r, path)
	}
	mux.HandleFunc("GET /api/admin/backups/{name}", func(w http.ResponseWriter, r *http.Request) {
		if consumeBackupDownloadToken(r.URL.Query().Get("token"), r.PathValue("name")) {
			downloadSafetyBackup(w, r)
			return
		}
		guard(downloadSafetyBackup)(w, r)
	})

	mux.HandleFunc("POST /api/admin/backups/restore", guard(func(w http.ResponseWriter, r *http.Request) {
		if !sameOrigin(r) {
			respond(w, 403, map[string]string{"error": "Origen inválido"})
			return
		}
		backupRestoreMu.Lock()
		defer backupRestoreMu.Unlock()
		if err := os.MkdirAll(backupDirectory(), 0700); err != nil {
			respond(w, 500, map[string]string{"error": "No se pudo preparar el almacenamiento de respaldos"})
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, maxBackupUpload)
		parseErr := r.ParseMultipartForm(16 << 20)
		if r.MultipartForm != nil {
			defer r.MultipartForm.RemoveAll()
		}
		if parseErr != nil {
			respond(w, 413, map[string]string{"error": "El respaldo excede el máximo de 512 MB o no es multipart"})
			return
		}
		file, header, err := r.FormFile("backup")
		if err != nil {
			respond(w, 400, map[string]string{"error": "Selecciona un archivo de respaldo .dump"})
			return
		}
		defer file.Close()
		if !strings.EqualFold(filepath.Ext(header.Filename), ".dump") {
			respond(w, 400, map[string]string{"error": "Formato no admitido. Selecciona un respaldo PostgreSQL .dump descargado desde Administración"})
			return
		}
		upload, err := os.CreateTemp(backupDirectory(), ".restore-upload-*.dump")
		if err != nil {
			respond(w, 500, map[string]string{"error": "No se pudo guardar temporalmente el archivo"})
			return
		}
		uploadPath := upload.Name()
		defer os.Remove(uploadPath)
		if _, err = io.Copy(upload, file); err != nil {
			upload.Close()
			respond(w, 400, map[string]string{"error": "No se pudo leer el archivo cargado"})
			return
		}
		if err = upload.Close(); err != nil {
			respond(w, 500, map[string]string{"error": "No se pudo guardar temporalmente el archivo"})
			return
		}
		if err = validateBackupArchive(r.Context(), uploadPath); err != nil {
			respond(w, 400, map[string]string{"error": "El archivo no es un respaldo compatible con este POS: " + err.Error()})
			return
		}

		config, err := pgx.ParseConfig(os.Getenv("DATABASE_URL"))
		if err != nil {
			respond(w, 500, map[string]string{"error": "Configuración de base de datos inválida"})
			return
		}
		if config.Database != "pos" {
			respond(w, 500, map[string]string{"error": "La restauración está configurada solo para la base de datos pos"})
			return
		}
		adminConfig := config.Copy()
		adminConfig.Database = "postgres"
		adminConn, err := pgx.ConnectConfig(r.Context(), adminConfig)
		if err != nil {
			respond(w, 500, map[string]string{"error": "No se pudo abrir la conexión administrativa de PostgreSQL"})
			return
		}
		defer adminConn.Close(context.Background())

		suffix := fmt.Sprintf("%d", time.Now().UnixNano())
		stagingDB := "pos_restore_" + suffix
		oldDB := "pos_previous_" + suffix
		if _, err = adminConn.Exec(r.Context(), `CREATE DATABASE "`+stagingDB+`"`); err != nil {
			respond(w, 500, map[string]string{"error": "No se pudo crear la base temporal de validación"})
			return
		}
		stagingExists := true
		defer func() {
			if stagingExists {
				_, _ = adminConn.Exec(context.Background(), `DROP DATABASE IF EXISTS "`+stagingDB+`" WITH (FORCE)`)
			}
		}()
		toolEnv, err := databaseToolEnv(stagingDB)
		if err != nil {
			respond(w, 500, map[string]string{"error": "Configuración de restauración inválida"})
			return
		}
		restore := exec.CommandContext(r.Context(), "pg_restore", "--exit-on-error", "--no-owner", "--no-privileges", "--dbname", stagingDB, uploadPath)
		restore.Env = append(os.Environ(), toolEnv...)
		if output, restoreErr := restore.CombinedOutput(); restoreErr != nil {
			respond(w, 400, map[string]string{"error": "El respaldo no pudo restaurarse en la base de prueba: " + truncateMessage(string(output), 500)})
			return
		}
		stagingPoolConfig, err := pgxpool.ParseConfig(os.Getenv("DATABASE_URL"))
		if err != nil {
			respond(w, 500, map[string]string{"error": "No se pudo validar la base temporal"})
			return
		}
		stagingPoolConfig.ConnConfig.Database = stagingDB
		stagingPool, err := pgxpool.NewWithConfig(r.Context(), stagingPoolConfig)
		if err != nil {
			respond(w, 500, map[string]string{"error": "No se pudo conectar a la base temporal"})
			return
		}
		if err = validateRestoredDatabase(r.Context(), stagingPool); err == nil {
			err = bootstrap(r.Context(), stagingPool)
		}
		if err != nil {
			stagingPool.Close()
			respond(w, 400, map[string]string{"error": "La estructura del respaldo no es compatible: " + truncateMessage(err.Error(), 400)})
			return
		}
		stagingPool.Close()

		safetyName := "pre-restore-" + time.Now().Format("20060102-150405-000000000") + ".dump"
		safetyPath := filepath.Join(backupDirectory(), safetyName)
		if err = createDatabaseDump(r.Context(), "pos", safetyPath); err != nil {
			_ = os.Remove(safetyPath)
			respond(w, 500, map[string]string{"error": "No se pudo crear el respaldo automático previo; no se restauró nada"})
			return
		}
		cleanupOldSafetyBackups(backupDirectory(), 10)
		actor := r.Context().Value(userKey).(Identity)
		audit(r.Context(), db, actor.ID, "backup.restore", "validated archive; safety backup="+safetyName)
		safetyToken, tokenErr := issueBackupDownloadToken(safetyName)
		if tokenErr != nil {
			respond(w, 500, map[string]string{"error": "No se pudo asegurar el acceso al respaldo previo; no se restauró nada"})
			return
		}

		if _, err = adminConn.Exec(r.Context(), `ALTER DATABASE "pos" WITH ALLOW_CONNECTIONS false`); err != nil {
			respond(w, 500, map[string]string{"error": "No se pudo pausar la base actual; no se restauró el respaldo"})
			return
		}
		if _, err = adminConn.Exec(r.Context(), `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='pos' AND pid<>pg_backend_pid()`); err != nil {
			_, _ = adminConn.Exec(context.Background(), `ALTER DATABASE "pos" WITH ALLOW_CONNECTIONS true`)
			respond(w, 500, map[string]string{"error": "No se pudieron cerrar las conexiones para restaurar"})
			return
		}
		if _, err = adminConn.Exec(r.Context(), `ALTER DATABASE "pos" RENAME TO "`+oldDB+`"`); err != nil {
			_, _ = adminConn.Exec(context.Background(), `ALTER DATABASE "pos" WITH ALLOW_CONNECTIONS true`)
			respond(w, 500, map[string]string{"error": "No se pudo apartar la base actual; no se restauró el respaldo"})
			return
		}
		if _, err = adminConn.Exec(r.Context(), `ALTER DATABASE "`+stagingDB+`" RENAME TO "pos"`); err != nil {
			_, _ = adminConn.Exec(context.Background(), `ALTER DATABASE "`+oldDB+`" RENAME TO "pos"`)
			_, _ = adminConn.Exec(context.Background(), `ALTER DATABASE "pos" WITH ALLOW_CONNECTIONS true`)
			respond(w, 500, map[string]string{"error": "No se pudo activar la base restaurada; se conservó la base anterior"})
			return
		}
		stagingExists = false
		if _, err = adminConn.Exec(r.Context(), `DROP DATABASE "`+oldDB+`"`); err != nil {
			respond(w, 200, map[string]any{"ok": true, "warning": "Respaldo restaurado. La base previa quedó conservada temporalmente.", "safetyBackup": safetyName, "safetyToken": safetyToken})
			return
		}
		respond(w, 200, map[string]any{"ok": true, "warning": "Respaldo restaurado. Se cerraron las sesiones activas del sistema.", "safetyBackup": safetyName, "safetyToken": safetyToken})
	}))
}

func issueBackupDownloadToken(name string) (string, error) {
	bytes := make([]byte, 32)
	if _, err := rand.Read(bytes); err != nil {
		return "", err
	}
	token := hex.EncodeToString(bytes)
	now := time.Now()
	backupTokenMu.Lock()
	defer backupTokenMu.Unlock()
	for existing, entry := range backupTokens {
		if now.After(entry.expiresAt) {
			delete(backupTokens, existing)
		}
	}
	backupTokens[token] = backupDownloadToken{name: name, expiresAt: now.Add(30 * time.Minute)}
	return token, nil
}

func consumeBackupDownloadToken(token, name string) bool {
	if len(token) != 64 {
		return false
	}
	backupTokenMu.Lock()
	defer backupTokenMu.Unlock()
	entry, exists := backupTokens[token]
	delete(backupTokens, token)
	return exists && entry.name == name && time.Now().Before(entry.expiresAt)
}

func validateBackupArchive(ctx context.Context, path string) error {
	command := exec.CommandContext(ctx, "pg_restore", "--list", path)
	output, err := command.CombinedOutput()
	if err != nil {
		return fmt.Errorf("índice de respaldo inválido")
	}
	contents := string(output)
	for _, table := range []string{"TABLE public products", "TABLE public sales", "TABLE public sale_items", "TABLE public users", "TABLE public companies", "TABLE public branches", "TABLE public registers"} {
		if !strings.Contains(contents, table) {
			return fmt.Errorf("faltan tablas requeridas (%s)", strings.TrimPrefix(table, "TABLE public "))
		}
	}
	return nil
}

func validateRestoredDatabase(ctx context.Context, pool *pgxpool.Pool) error {
	var valid bool
	err := pool.QueryRow(ctx, `SELECT to_regclass('public.products') IS NOT NULL AND to_regclass('public.sales') IS NOT NULL AND to_regclass('public.sale_items') IS NOT NULL AND to_regclass('public.users') IS NOT NULL AND to_regclass('public.companies') IS NOT NULL AND to_regclass('public.branches') IS NOT NULL AND to_regclass('public.registers') IS NOT NULL`).Scan(&valid)
	if err != nil {
		return err
	}
	if !valid {
		return fmt.Errorf("faltan tablas principales del POS")
	}
	return nil
}

func truncateMessage(message string, limit int) string {
	message = strings.TrimSpace(message)
	if len(message) > limit {
		return message[:limit] + "..."
	}
	return message
}

func cleanupOldSafetyBackups(dir string, keep int) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return
	}
	type backupFile struct {
		name    string
		modTime time.Time
	}
	files := make([]backupFile, 0)
	for _, entry := range entries {
		if entry.IsDir() || !backupNamePattern.MatchString(entry.Name()) {
			continue
		}
		info, err := entry.Info()
		if err == nil {
			files = append(files, backupFile{name: entry.Name(), modTime: info.ModTime()})
		}
	}
	sort.Slice(files, func(i, j int) bool { return files[i].modTime.After(files[j].modTime) })
	if len(files) <= keep {
		return
	}
	for _, file := range files[keep:] {
		_ = os.Remove(filepath.Join(dir, file.name))
	}
}
