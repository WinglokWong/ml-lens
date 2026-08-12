package main

import (
	"database/sql"
	"log/slog"
	"net/http"
	"os"
	"strings"
	"time"

	"mlvisual/backend/internal/server"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	databaseURL := env("DATABASE_URL", "postgres://mluser:mlpassword@localhost:5432/mlvisual?sslmode=disable")
	secret := os.Getenv("JWT_SECRET")
	if len(secret) < 32 {
		logger.Error("JWT_SECRET must contain at least 32 characters")
		os.Exit(1)
	}
	var dbErr error
	var db = (*sql.DB)(nil)
	for attempt := 1; attempt <= 15; attempt++ {
		db, dbErr = server.Open(databaseURL)
		if dbErr == nil {
			break
		}
		logger.Warn("database not ready", "attempt", attempt, "error", dbErr)
		time.Sleep(2 * time.Second)
	}
	if dbErr != nil {
		logger.Error("database unavailable", "error", dbErr)
		os.Exit(1)
	}
	defer db.Close()
	if err := server.Migrate(db); err != nil {
		logger.Error("migration failed", "error", err)
		os.Exit(1)
	}
	if err := server.BootstrapAdmin(db, os.Getenv("ADMIN_USERNAME"), os.Getenv("ADMIN_PASSWORD")); err != nil {
		logger.Error("admin bootstrap failed", "error", err)
		os.Exit(1)
	}
	app := &server.App{DB: db, Secret: []byte(secret), SecureCookie: strings.EqualFold(os.Getenv("APP_ENV"), "production"), Logger: logger, PythonBin: env("PYTHON_BIN", "python3"), PythonScripts: env("PYTHON_SCRIPT_DIR", "../public/python")}
	httpServer := &http.Server{Addr: env("HTTP_ADDR", ":8080"), Handler: app.Handler(), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 40 * time.Second, WriteTimeout: 40 * time.Second, IdleTimeout: 60 * time.Second}
	logger.Info("server started", "address", httpServer.Addr)
	if err := httpServer.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		logger.Error("server stopped", "error", err)
		os.Exit(1)
	}
}

func env(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}
