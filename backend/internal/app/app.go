package app

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"
	"mebli/backend/internal/domain"
	"mebli/backend/migrations"
)

type App struct {
	DB                                *pgxpool.Pool
	DataDir, Origin, PDFURL, BotToken string
	ChromePath                        string
	Secure                            bool
	limits                            sync.Map
	client                            *http.Client
	pdfSlots                          chan struct{}
}
type contextKey string

const userKey contextKey = "user"

func ID() string {
	b := make([]byte, 20)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return hex.EncodeToString(b)
}
func hash(s string) string { v := sha256.Sum256([]byte(s)); return hex.EncodeToString(v[:]) }
func jsonResponse(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(v); err != nil {
		slog.Error("encode response", "error", err)
	}
}
func fail(w http.ResponseWriter, status int, msg string) {
	jsonResponse(w, status, map[string]string{"error": msg})
}
func decode(w http.ResponseWriter, r *http.Request, v any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, 2<<20)
	d := json.NewDecoder(r.Body)
	d.DisallowUnknownFields()
	if err := d.Decode(v); err != nil {
		fail(w, 400, "invalid_request")
		return false
	}
	var extra any
	if err := d.Decode(&extra); err != io.EOF {
		fail(w, 400, "invalid_request")
		return false
	}
	return true
}
func user(r *http.Request) domain.User { return r.Context().Value(userKey).(domain.User) }
func (a *App) internal(w http.ResponseWriter, err error) {
	slog.Error("request failed", "error", err)
	fail(w, 500, "server_error")
}
func New(ctx context.Context) (*App, error) {
	db, err := pgxpool.New(ctx, os.Getenv("DATABASE_URL"))
	if err != nil {
		return nil, err
	}
	if err = db.Ping(ctx); err != nil {
		return nil, err
	}
	if _, err = db.Exec(ctx, migrations.Schema); err != nil {
		return nil, err
	}
	a := &App{DB: db, DataDir: env("DATA_DIR", "../.data"), Origin: env("APP_ORIGIN", "http://localhost:5173"), PDFURL: env("PDF_URL", "http://localhost:3001"), BotToken: os.Getenv("TELEGRAM_BOT_TOKEN"), Secure: os.Getenv("COOKIE_SECURE") == "true", client: &http.Client{Timeout: 60 * time.Second}}
	a.ChromePath = os.Getenv("CHROME_PATH")
	a.pdfSlots = make(chan struct{}, 2)
	if err = os.MkdirAll(a.DataDir, 0700); err != nil {
		return nil, err
	}
	b, _ := json.Marshal(domain.DefaultSettings())
	if _, err = db.Exec(ctx, "INSERT INTO settings(id,version,data) VALUES(1,1,$1) ON CONFLICT DO NOTHING", b); err != nil {
		return nil, err
	}
	var count int
	if err = db.QueryRow(ctx, "SELECT count(*) FROM users WHERE role='owner'").Scan(&count); err != nil {
		return nil, err
	}
	if count == 0 {
		password := os.Getenv("OWNER_PASSWORD")
		email := strings.ToLower(strings.TrimSpace(os.Getenv("OWNER_EMAIL")))
		if len(password) < 12 || len(password) > 72 || email == "" {
			return nil, errors.New("first launch requires OWNER_EMAIL and OWNER_PASSWORD of at least 12 characters")
		}
		pw, hashErr := bcrypt.GenerateFromPassword([]byte(password), 12)
		if hashErr != nil {
			return nil, hashErr
		}
		_, err = db.Exec(ctx, "INSERT INTO users(id,name,email,role,password_hash) VALUES($1,$2,$3,'owner',$4)", ID(), env("OWNER_NAME", "Власник"), email, string(pw))
		if err != nil {
			return nil, err
		}
	}
	return a, nil
}
func env(k, d string) string {
	if s := os.Getenv(k); s != "" {
		return s
	}
	return d
}
func (a *App) Settings(ctx context.Context) (domain.Settings, error) {
	var s domain.Settings
	var b []byte
	err := a.DB.QueryRow(ctx, "SELECT data FROM settings WHERE id=1").Scan(&b)
	if err != nil {
		return s, err
	}
	err = json.Unmarshal(b, &s)
	for i := range s.Prices {
		s.Prices[i].Category = domain.PriceCategory(s.Prices[i])
	}
	return s, err
}
func (a *App) order(ctx context.Context, id string) (domain.Order, error) {
	var o domain.Order
	var b []byte
	err := a.DB.QueryRow(ctx, "SELECT data FROM orders WHERE id=$1", id).Scan(&b)
	if err != nil {
		return o, err
	}
	err = json.Unmarshal(b, &o)
	return o, err
}
func (a *App) saveOrder(ctx context.Context, o *domain.Order, version int, event *domain.Event) error {
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	o.Version = version + 1
	o.UpdatedAt = time.Now().UTC()
	if event != nil {
		o.Events = append(o.Events, *event)
	}
	b, _ := json.Marshal(o)
	res, err := tx.Exec(ctx, "UPDATE orders SET version=$1,data=$2 WHERE id=$3 AND version=$4", o.Version, b, o.ID, version)
	if err != nil {
		return err
	}
	if res.RowsAffected() != 1 {
		return errors.New("conflict")
	}
	if event != nil && strings.HasPrefix(event.Text, "Статус:") {
		if err = a.enqueue(ctx, tx, o.Number, event.Text); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}
func (a *App) Routes() http.Handler {
	m := http.NewServeMux()
	m.HandleFunc("GET /api/v1/health", func(w http.ResponseWriter, r *http.Request) {
		if err := a.DB.Ping(r.Context()); err != nil {
			fail(w, 503, "database_unavailable")
			return
		}
		jsonResponse(w, 200, map[string]string{"status": "ok"})
	})
	m.HandleFunc("POST /api/v1/auth/login", a.login)
	m.HandleFunc("GET /api/v1/public/config", a.publicConfig)
	m.HandleFunc("POST /api/v1/public/estimate", a.estimate)
	m.HandleFunc("POST /api/v1/public/leads", a.createLead)
	m.Handle("GET /api/v1/auth/me", a.auth(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { jsonResponse(w, 200, user(r)) })))
	m.Handle("POST /api/v1/auth/logout", a.auth(http.HandlerFunc(a.logout)))
	m.Handle("GET /api/v1/catalog", a.auth(http.HandlerFunc(a.catalog)))
	m.Handle("GET /api/v1/orders", a.auth(http.HandlerFunc(a.listOrders)))
	m.Handle("POST /api/v1/orders", a.auth(http.HandlerFunc(a.createManual)))
	m.Handle("GET /api/v1/orders/{id}", a.auth(http.HandlerFunc(a.getOrder)))
	m.Handle("PATCH /api/v1/orders/{id}", a.auth(http.HandlerFunc(a.updateOrder)))
	m.Handle("POST /api/v1/calculate", a.auth(http.HandlerFunc(a.calculate)))
	m.Handle("POST /api/v1/orders/{id}/revisions", a.auth(http.HandlerFunc(a.createRevision)))
	m.Handle("GET /api/v1/orders/{id}/revisions", a.auth(http.HandlerFunc(a.listRevisions)))
	m.Handle("GET /api/v1/revisions/{id}/preview", a.auth(http.HandlerFunc(a.preview)))
	m.Handle("GET /api/v1/revisions/{id}/pdf", a.auth(http.HandlerFunc(a.pdf)))
	m.Handle("GET /api/v1/photos/{id}", a.auth(http.HandlerFunc(a.photo)))
	m.Handle("POST /api/v1/orders/{id}/photos", a.auth(http.HandlerFunc(a.addPhotos)))
	m.Handle("GET /api/v1/staff", a.auth(http.HandlerFunc(a.staff)))
	m.Handle("GET /api/v1/settings", a.owner(http.HandlerFunc(a.getSettings)))
	m.Handle("PUT /api/v1/settings", a.owner(http.HandlerFunc(a.putSettings)))
	m.Handle("POST /api/v1/staff", a.owner(http.HandlerFunc(a.addStaff)))
	m.Handle("PATCH /api/v1/staff/{id}", a.owner(http.HandlerFunc(a.patchStaff)))
	m.Handle("GET /api/v1/notifications", a.owner(http.HandlerFunc(a.notifications)))
	return a.middleware(m)
}

type bucket struct {
	mu    sync.Mutex
	count int
	at    time.Time
}

func (a *App) allow(r *http.Request) bool {
	host, _, _ := net.SplitHostPort(r.RemoteAddr)
	key := host + strings.Split(r.URL.Path, "/")[3]
	v, _ := a.limits.LoadOrStore(key, &bucket{at: time.Now()})
	b := v.(*bucket)
	b.mu.Lock()
	defer b.mu.Unlock()
	if time.Since(b.at) > time.Minute {
		b.at = time.Now()
		b.count = 0
	}
	b.count++
	return b.count <= 30
}
func (a *App) middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "same-origin")
		w.Header().Set("X-Frame-Options", "SAMEORIGIN")
		w.Header().Set("Cache-Control", "no-store")
		defer func() {
			if v := recover(); v != nil {
				slog.Error("panic", "value", v)
				fail(w, 500, "server_error")
			}
		}()
		if r.Method != "GET" && r.Method != "HEAD" && r.Method != "OPTIONS" {
			origin := r.Header.Get("Origin")
			if origin != "" && origin != a.Origin {
				fail(w, 403, "origin_rejected")
				return
			}
			if r.Header.Get("Sec-Fetch-Site") == "cross-site" {
				fail(w, 403, "origin_rejected")
				return
			}
		}
		if (strings.HasPrefix(r.URL.Path, "/api/v1/public") || r.URL.Path == "/api/v1/auth/login") && !a.allow(r) {
			w.Header().Set("Retry-After", "60")
			fail(w, 429, "rate_limited")
			return
		}
		next.ServeHTTP(w, r)
	})
}
func (a *App) auth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		c, err := r.Cookie("mebli_session")
		if err != nil {
			fail(w, 401, "unauthorized")
			return
		}
		var u domain.User
		err = a.DB.QueryRow(r.Context(), "SELECT u.id,u.name,u.email,u.role,u.active FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token_hash=$1 AND s.expires_at>now() AND u.active", hash(c.Value)).Scan(&u.ID, &u.Name, &u.Email, &u.Role, &u.Active)
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, 401, "unauthorized")
			return
		}
		if err != nil {
			a.internal(w, err)
			return
		}
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), userKey, u)))
	})
}
func (a *App) owner(next http.Handler) http.Handler {
	return a.auth(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if user(r).Role != "owner" {
			fail(w, 403, "forbidden")
			return
		}
		next.ServeHTTP(w, r)
	}))
}
