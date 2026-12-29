# Testing

SQLite makes this easy: every test gets a database of its own, in memory, in less than a millisecond. There is nothing to clean up, and
the tests can run at the same time.

```terium
#| import assert
#| import orm
#| import sqlite
#| struct Author do
#|   id: Int
#|   name: String
#|   born: Option[Int]
#| end
#| struct NewAuthor do
#|   name: String
#|   born: Option[Int]
#| end
#| struct Book do
#|   id: Int
#|   @orm.Unique
#|   title: String
#|   @orm.Index
#|   @orm.References("authors(id)")
#|   author: Int
#|   year: Int
#|   price: Decimal
#|   in_print: Bool = true
#| end
#| struct NewBook do
#|   title: String
#|   author: Int
#|   year: Int
#|   price: Decimal
#| end
fn shop() Address[Database] do
  db = sqlite.open(":memory:") |> results.unwrap
  orm.create(db, Author) |> results.unwrap
  orm.create(db, Book) |> results.unwrap
  db
end

test "a title is only there once" do
  db = shop()
  mary = orm.insert(db, Author, NewAuthor(name: "Mary Shelley", born: Some(1797))) |> results.unwrap
  book = NewBook(title: "Frankenstein", author: mary.id, year: 1818, price: Decimal("8"))
  assert.is_true(orm.insert(db, Book, book) |> results.is_ok)
  assert.is_true(orm.insert(db, Book, book) |> results.is_err)
end
```

The database closes with the actor that opened it, which is the test.

If your program has [steps](migrations.md), use `orm.migrate(db, STEPS)` in place of `orm.create`. Then the tests also try those.

## With PostgreSQL

If your program uses PostgreSQL, the tests should too, at least those that touch the database: `like`, the order of NULL and the messages of
errors are different. A container is ready in a few seconds:

```sh
$ docker run -d --rm --name shop-test -p 127.0.0.1:5433:5432 -e POSTGRES_PASSWORD=secret postgres:17-alpine -c fsync=off
$ TEST_DB=postgres://postgres:secret@localhost:5433/postgres terium test
$ docker stop shop-test
```

`fsync=off` makes it faster, and is only for data that nobody needs. All tests share that server, so give each one a schema of its own. The
parameter `search_path` in the URL says which one a connection uses:

```terium
#| import ids
#| import pg
fn empty_db() Address[Pool] do
  url = system.env("TEST_DB") |> options.unwrap
  name = "test_" + strings.replace(ids.v7().value, "-", "")
  admin = pg.connect(url) |> results.unwrap
  call Run("create schema #{name}") on admin |> results.unwrap
  pg.connect("#{url}?search_path=#{name}&pool=2") |> results.unwrap
end
#| fn main(), do: io.print("fine")
```

## Without a database

A function that only builds a query can be tested by its SQL, and one that only computes needs no database at all. Keep the rules of your shop in
functions that take and return structs, and most of your tests will be of that kind.
