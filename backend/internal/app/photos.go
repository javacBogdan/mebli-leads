package app

import (
	"bytes"
	"errors"
	_ "golang.org/x/image/webp"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"mebli/backend/internal/domain"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"time"
)

var safeID = regexp.MustCompile(`^[a-f0-9]{40}$`)

func (a *App) removePhotos(ps []domain.Photo) {
	for _, p := range ps {
		if safeID.MatchString(p.ID) {
			os.Remove(filepath.Join(a.DataDir, p.ID))
		}
	}
}
func (a *App) storePhotos(r *http.Request) (out []domain.Photo, err error) {
	out = []domain.Photo{}
	defer func() {
		if err != nil {
			a.removePhotos(out)
		}
	}()
	files := r.MultipartForm.File["photos"]
	if len(files) > 5 {
		return out, errors.New("max_5_photos")
	}
	for _, fh := range files {
		if fh.Size > 10<<20 || fh.Size == 0 {
			return out, errors.New("max_10mb_photo")
		}
		f, e := fh.Open()
		if e != nil {
			return out, e
		}
		data, e := io.ReadAll(io.LimitReader(f, 10<<20+1))
		f.Close()
		if e != nil {
			return out, e
		}
		mime := http.DetectContentType(data)
		if mime != "image/jpeg" && mime != "image/png" && mime != "image/webp" {
			return out, errors.New("invalid_image_type")
		}
		cfg, _, e := image.DecodeConfig(bytes.NewReader(data))
		if e != nil || cfg.Width < 1 || cfg.Height < 1 || int64(cfg.Width)*int64(cfg.Height) > 50000000 {
			return out, errors.New("invalid_image")
		}
		if _, _, e = image.Decode(bytes.NewReader(data)); e != nil {
			return out, errors.New("invalid_image")
		}
		id := ID()
		if e = os.WriteFile(filepath.Join(a.DataDir, id), data, 0600); e != nil {
			return out, e
		}
		out = append(out, domain.Photo{ID: id, Name: filepath.Base(fh.Filename), MIME: mime})
	}
	return out, nil
}
func (a *App) addPhotos(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 52<<20)
	if err := r.ParseMultipartForm(1 << 20); err != nil {
		fail(w, 400, "invalid_upload")
		return
	}
	defer r.MultipartForm.RemoveAll()
	o, err := a.order(r.Context(), r.PathValue("id"))
	if err != nil {
		fail(w, 404, "not_found")
		return
	}
	ps, err := a.storePhotos(r)
	if err != nil {
		fail(w, 400, err.Error())
		return
	}
	if len(o.Photos)+len(ps) > 5 {
		a.removePhotos(ps)
		fail(w, 400, "max_5_photos")
		return
	}
	o.Photos = append(o.Photos, ps...)
	err = a.saveOrder(r.Context(), &o, o.Version, &domain.Event{At: time.Now().UTC(), Actor: user(r).Name, Text: "Фото додано", TextRU: "Фото добавлены"})
	if err != nil {
		a.removePhotos(ps)
		fail(w, 409, "conflict")
		return
	}
	jsonResponse(w, 200, o)
}
func (a *App) photo(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !safeID.MatchString(id) {
		fail(w, 404, "not_found")
		return
	}
	var found bool
	err := a.DB.QueryRow(r.Context(), "SELECT EXISTS(SELECT 1 FROM orders WHERE data->'photos' @> $1::jsonb)", `[{"id":"`+id+`"}]`).Scan(&found)
	if err != nil {
		a.internal(w, err)
		return
	}
	if !found {
		fail(w, 404, "not_found")
		return
	}
	f, err := os.Open(filepath.Join(a.DataDir, id))
	if err != nil {
		fail(w, 404, "not_found")
		return
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil {
		a.internal(w, err)
		return
	}
	http.ServeContent(w, r, "photo", info.ModTime(), f)
}
