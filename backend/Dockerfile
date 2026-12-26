FROM golang:1.23-alpine AS build
WORKDIR /app
COPY go.mod ./
COPY . .
RUN go mod tidy && CGO_ENABLED=0 GOOS=linux go build -o /pos .
FROM alpine:3.21
WORKDIR /app
RUN apk add --no-cache postgresql16-client
COPY --from=build /pos /pos
COPY --from=build /app/security.sql /app/security.sql
COPY --from=build /app/organization.sql /app/organization.sql
COPY --from=build /app/operations.sql /app/operations.sql
COPY --from=build /app/catalog.sql /app/catalog.sql
EXPOSE 8081
CMD ["/pos"]
