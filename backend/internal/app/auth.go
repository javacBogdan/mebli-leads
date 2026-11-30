package app

import (
	"golang.org/x/crypto/bcrypt"
	"mebli/backend/internal/domain"
	"net/http"
	"net/mail"
	"strings"
	"time"
)

func (a *App) login(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if !decode(w, r, &in) {
		return
	}
	var u domain.User
	var pw string
	err := a.DB.QueryRow(r.Context(), "SELECT id,name,email,role,active,password_hash FROM users WHERE email=$1 AND active", strings.ToLower(strings.TrimSpace(in.Email))).Scan(&u.ID, &u.Name, &u.Email, &u.Role, &u.Active, &pw)
	if err != nil {
		bcrypt.CompareHashAndPassword([]byte("$2a$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW"), []byte(in.Password))
		fail(w, 401, "invalid_credentials")
		return
	}
	if bcrypt.CompareHashAndPassword([]byte(pw), []byte(in.Password)) != nil {
		fail(w, 401, "invalid_credentials")
		return
	}
	token := ID() + ID()
	_, err = a.DB.Exec(r.Context(), "INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,$3)", hash(token), u.ID, time.Now().Add(7*24*time.Hour))
	if err != nil {
		a.internal(w, err)
		return
	}
	http.SetCookie(w, &http.Cookie{Name: "mebli_session", Value: token, Path: "/", HttpOnly: true, Secure: a.Secure, SameSite: http.SameSiteLaxMode, MaxAge: 7 * 24 * 3600})
	jsonResponse(w, 200, u)
}
func (a *App) logout(w http.ResponseWriter, r *http.Request) {
	c, _ := r.Cookie("mebli_session")
	if c != nil {
		if _, err := a.DB.Exec(r.Context(), "DELETE FROM sessions WHERE token_hash=$1", hash(c.Value)); err != nil {
			a.internal(w, err)
			return
		}
	}
	http.SetCookie(w, &http.Cookie{Name: "mebli_session", Path: "/", HttpOnly: true, Secure: a.Secure, SameSite: http.SameSiteLaxMode, MaxAge: -1})
	jsonResponse(w, 200, map[string]bool{"ok": true})
}
func (a *App) staff(w http.ResponseWriter, r *http.Request) {
	rows, err := a.DB.Query(r.Context(), "SELECT id,name,email,role,active FROM users ORDER BY name")
	if err != nil {
		a.internal(w, err)
		return
	}
	defer rows.Close()
	out := []domain.User{}
	for rows.Next() {
		var u domain.User
		if err = rows.Scan(&u.ID, &u.Name, &u.Email, &u.Role, &u.Active); err != nil {
			a.internal(w, err)
			return
		}
		out = append(out, u)
	}
	if rows.Err() != nil {
		a.internal(w, rows.Err())
		return
	}
	jsonResponse(w, 200, out)
}
func (a *App) addStaff(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Name     string `json:"name"`
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if !decode(w, r, &in) {
		return
	}
	in.Email = strings.ToLower(strings.TrimSpace(in.Email))
	if _, err := mail.ParseAddress(in.Email); err != nil || len(in.Password) < 12 || len(in.Password) > 72 || strings.TrimSpace(in.Name) == "" || len(in.Name) > 120 {
		fail(w, 400, "invalid_staff")
		return
	}
	pw, err := bcrypt.GenerateFromPassword([]byte(in.Password), 12)
	if err != nil {
		a.internal(w, err)
		return
	}
	u := domain.User{ID: ID(), Name: in.Name, Email: in.Email, Role: "manager", Active: true}
	_, err = a.DB.Exec(r.Context(), "INSERT INTO users(id,name,email,role,password_hash) VALUES($1,$2,$3,$4,$5)", u.ID, u.Name, u.Email, u.Role, string(pw))
	if err != nil {
		fail(w, 409, "email_exists")
		return
	}
	jsonResponse(w, 201, u)
}
func (a *App) patchStaff(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Active   bool   `json:"active"`
		Password string `json:"password"`
	}
	if !decode(w, r, &in) {
		return
	}
	id := r.PathValue("id")
	var role string
	if err := a.DB.QueryRow(r.Context(), "SELECT role FROM users WHERE id=$1", id).Scan(&role); err != nil {
		fail(w, 404, "not_found")
		return
	}
	if role == "owner" {
		fail(w, 400, "owner_cannot_be_disabled")
		return
	}
	if in.Password != "" && (len(in.Password) < 12 || len(in.Password) > 72) {
		fail(w, 400, "password_length")
		return
	}
	tx, err := a.DB.Begin(r.Context())
	if err != nil {
		a.internal(w, err)
		return
	}
	defer tx.Rollback(r.Context())
	if _, err = tx.Exec(r.Context(), "UPDATE users SET active=$1 WHERE id=$2", in.Active, id); err == nil && in.Password != "" {
		pw, _ := bcrypt.GenerateFromPassword([]byte(in.Password), 12)
		_, err = tx.Exec(r.Context(), "UPDATE users SET password_hash=$1 WHERE id=$2", string(pw), id)
	}
	if err == nil {
		_, err = tx.Exec(r.Context(), "DELETE FROM sessions WHERE user_id=$1", id)
	}
	if err == nil {
		err = tx.Commit(r.Context())
	}
	if err != nil {
		a.internal(w, err)
		return
	}
	jsonResponse(w, 200, map[string]bool{"ok": true})
}
