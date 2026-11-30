package app

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/jackc/pgx/v5"
	"io"
	"mebli/backend/internal/domain"
	"net/http"
	"time"
)

func (a *App) enqueue(ctx context.Context, tx pgx.Tx, number int64, text string) error {
	var b []byte
	if err := tx.QueryRow(ctx, "SELECT data FROM settings WHERE id=1").Scan(&b); err != nil {
		return err
	}
	var s domain.Settings
	if err := json.Unmarshal(b, &s); err != nil {
		return err
	}
	if !s.TelegramEnabled {
		return nil
	}
	payload, _ := json.Marshal(map[string]any{"chat_id": s.TelegramChat, "text": fmt.Sprintf("Mebli · #%04d\n%s", number, text)})
	_, err := tx.Exec(ctx, "INSERT INTO jobs(payload) VALUES($1)", payload)
	return err
}
func (a *App) Worker(ctx context.Context) {
	ticker := time.NewTicker(5 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			a.deliver(ctx)
			a.DB.Exec(ctx, "DELETE FROM sessions WHERE expires_at<now()")
		}
	}
}
func (a *App) deliver(ctx context.Context) {
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return
	}
	defer tx.Rollback(ctx)
	var id int64
	var payload []byte
	var attempts int
	err = tx.QueryRow(ctx, "SELECT id,payload,attempts FROM jobs WHERE delivered_at IS NULL AND attempts<8 AND next_at<=now() ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED").Scan(&id, &payload, &attempts)
	if err != nil {
		return
	}
	err = a.sendTelegram(ctx, payload)
	if err == nil {
		_, err = tx.Exec(ctx, "UPDATE jobs SET delivered_at=now(),last_error='' WHERE id=$1", id)
	} else {
		delay := time.Duration(1<<attempts) * 30 * time.Second
		_, err = tx.Exec(ctx, "UPDATE jobs SET attempts=attempts+1,next_at=$1,last_error=$2 WHERE id=$3", time.Now().Add(delay), err.Error(), id)
	}
	if err == nil {
		tx.Commit(ctx)
	}
}
func (a *App) sendTelegram(ctx context.Context, payload []byte) error {
	if a.BotToken == "" {
		return errors.New("telegram_token_missing")
	}
	req, err := http.NewRequestWithContext(ctx, "POST", "https://api.telegram.org/bot"+a.BotToken+"/sendMessage", bytes.NewReader(payload))
	if err != nil {
		return errors.New("telegram_configuration_error")
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := a.client.Do(req)
	if err != nil {
		return errors.New("telegram_network_error")
	}
	defer resp.Body.Close()
	var out struct {
		OK bool `json:"ok"`
	}
	if err = json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&out); err != nil || !out.OK || resp.StatusCode != 200 {
		return fmt.Errorf("telegram_http_%d", resp.StatusCode)
	}
	return nil
}
func (a *App) notifications(w http.ResponseWriter, r *http.Request) {
	var pending, failed int
	if err := a.DB.QueryRow(r.Context(), "SELECT count(*) FILTER(WHERE delivered_at IS NULL AND attempts<8),count(*) FILTER(WHERE delivered_at IS NULL AND attempts>=8) FROM jobs").Scan(&pending, &failed); err != nil {
		a.internal(w, err)
		return
	}
	jsonResponse(w, 200, map[string]any{"configured": a.BotToken != "", "pending": pending, "failed": failed})
}
