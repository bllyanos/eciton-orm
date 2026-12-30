# In a web server

Let us put it all together: a small JSON API for the bookshop, with one file for the database, and one for the routes.

```eciton
import http
import json
import lists
import log
import orm
import results
import sqlite
import strings

struct Book do
  id: Int
  @orm.Unique
  title: String
  year: Int
end

struct NewBook do
  title: String
  year: Int
end

STEPS = ["create table books (id integer primary key, title text not null unique, year integer not null)"]

fn route(request: Request, db: Address[Database]) Response
fn route(Request(method: "GET", path: ["books"], ..), db) do
  orm.from(Book) |> orm.order_by(Book.title) |> orm.limit(100) |> orm.all(db) |> answer
end

fn route(Request(method: "GET", path: ["books", id], ..), db) do
  match strings.parse_int(id) do
    Some(id) -> orm.find(db, Book, id) |> answer_one
    None -> http.status(404)
  end
end

fn route(Request(method: "POST", path: ["books"], ..) as request, db) do
  book: Result[NewBook, String] = http.body_text(request) |> results.then(text -> json.read(text))
  match book do
    Ok(book) -> orm.insert(db, Book, book) |> answer
    Err(why) -> http.text(why) with (status: 422)
  end
end

fn route(_, _), do: http.status(404)

fn answer[A](result: Result[A, String]) Response
fn answer(Ok(value)), do: http.json(value)
fn answer(Err(why)) do
  # What went wrong is for the log, and not for strangers.
  log.error("database", {"reason": why})
  http.status(500)
end

fn answer_one[A](result: Result[Option[A], String]) Response
fn answer_one(Ok(Some(value))), do: http.json(value)
fn answer_one(Ok(None)), do: http.status(404)
fn answer_one(Err(why)), do: answer(Err(why))

fn main() do
  db = sqlite.open("shop.db") |> results.unwrap
  orm.migrate(db, STEPS) |> results.unwrap
  http.serve(8080, request -> route(request, db))
end
```

Try it:

```sh
$ curl localhost:8080/books -d '{"title": "Kindred", "year": 1979}'
{"id":1,"title":"Kindred","year":1979}
$ curl localhost:8080/books
[{"id":1,"title":"Kindred","year":1979}]
```

- **One database for the whole program.** Every request runs in an actor of its own, and all of them use the same address. Do not
  open a database for each request.
- **`NewBook` decides what a client can send.** There is no `id` in it, so nobody can choose one.
- **The steps come first**, before the server accepts anything.
- **If the database cannot be opened, the program should not start**, so `results.unwrap` is right here.

A title that is there already is a 500 in this program, and should rather be a 409. With SQLite, look whether `why` contains `UNIQUE`,
and with PostgreSQL, use [`pg.code`](../postgres/errors.md).

`route` is a function from a request and a database to a response, so [a test](testing.md) can call it with a database in memory, and without
a server.
