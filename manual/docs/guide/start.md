# Getting started

In this chapter we make a project, store a few books in a database, and ask for them again.

## A project

If you do not have Tetramorium yet, one line [installs it](https://terium.editiano.com/guide/start.html). Then make a project, and add the ORM:

```sh
$ terium new shop
$ cd shop
$ terium add github.com/bllyanos/tetramorium-orm
```

SQLite is part of Tetramorium, so that is all.

## The first table

Put this into `src/main.terium`:

```terium
import io
import orm
import sqlite

struct Book do
  id: Int
  title: String
  year: Int
end

struct NewBook do
  title: String
  year: Int
end

fn work() Result[Void, String] do
  db = sqlite.open(":memory:")?
  orm.create(db, Book)?

  orm.insert(db, Book, NewBook(title: "Kindred", year: 1979))?
  orm.insert(db, Book, NewBook(title: "The Dispossessed", year: 1974))?

  books = orm.from(Book) |> orm.order_by(Book.year) |> orm.all(db)?
  for book in books do
    io.print(book.id, book.title)
  end
  Ok()
end

fn main() do
  match work() do
    Ok() -> io.print("done")
    Err(why) -> io.print("this went wrong:", why)
  end
end
```

```output
2 The Dispossessed
1 Kindred
done
```

Run it with `terium run`. Let us go through it:

- **`struct Book`** is a row of the table `books`. **`NewBook`** is a row that is not stored yet, so it has no `id`: the
  database makes one.
- **`orm.create`** creates the table if it does not exist.
- **`orm.insert`** returns the stored `Book`, with its `id`. We do not need it here.
- **`orm.from(Book)`** begins a query. Nothing happens until `orm.all(db)` executes it.
- **`?`** ends `work` early if something is an `Err`, for example because the disk is full.

`":memory:"` is a database that is gone when the program ends. Write `"shop.db"` instead, run the program twice, and
there are four books.

## The same with PostgreSQL

Add the client, and change one line:

```sh
$ terium add github.com/bllyanos/tetramorium-pg
```

```terium
#| import pg
#| fn work() Result[Address[Pool], String] do
db = pg.connect("postgres://app:secret@localhost/shop")?
#|   Ok(db)
#| end
#| fn main() do
#|   io.print(results.is_ok(work()))
#| end
```

Everything else stays as it is. If you have no server at hand, Docker starts one:

```sh
$ docker run -d -p 127.0.0.1:5432:5432 -e POSTGRES_USER=app -e POSTGRES_PASSWORD=secret -e POSTGRES_DB=shop postgres:17
```

Next, let us look at what a struct can say about its table.
