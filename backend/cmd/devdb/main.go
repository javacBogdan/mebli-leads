// devdb creates a named local development database; it never drops data.
package main

import (
	"context"
	"flag"
	"github.com/jackc/pgx/v5"
	"log"
	"os"
	"regexp"
)

func main() {
	name := flag.String("name", "mebli", "database to create")
	flag.Parse()
	if !regexp.MustCompile(`^mebli(_test)?$`).MatchString(*name) {
		log.Fatal("only mebli or mebli_test is allowed")
	}
	ctx := context.Background()
	c, err := pgx.Connect(ctx, os.Getenv("DATABASE_URL"))
	if err != nil {
		log.Fatal(err)
	}
	defer c.Close(ctx)
	var exists bool
	if err = c.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM pg_database WHERE datname=$1)", *name).Scan(&exists); err != nil {
		log.Fatal(err)
	}
	if exists {
		log.Print("database already exists")
		return
	}
	if _, err = c.Exec(ctx, "CREATE DATABASE "+pgx.Identifier{*name}.Sanitize()); err != nil {
		log.Fatal(err)
	}
	log.Print("created ", *name)
}
