# Bulk data

A million rows fit neither into a million statements, nor into memory. These functions send and read them as a stream, and whoever is faster
waits for the other.

## Writing many rows

`copy_in` is the fastest way into a table:

```eciton
#| import pg
#| fn work() Result[Void, String] do
#| db = pg.connect(options.unwrap(system.env("DATABASE_URL")))?
#| call Run("drop schema public cascade; create schema public") on db?
#| call Run("create table numbers (id int, name text)") on db?
count = pg.copy_in(db, "copy numbers (id, name) from stdin", out -> do
  cast Send(pg.line([Some("1"), Some("one")])) on out
  cast Send(pg.line([Some("2"), None])) on out
  Ok()
end)?
io.print(count)     # => 2
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

- **`pg.line`** makes one row in the text format of PostgreSQL, and `None` is NULL. You can also send the bytes of a file, with
  `copy ... from stdin (format csv)`.
- **It is atomic.** After an `Err` or a crash of your function, or one row that does not fit, nothing was inserted.

## Reading many rows

`fold_rows` gives your function one row after the other, decoded into a type, and with it what the last call returned:

```eciton
#| import pg
struct Number do
  n: Int
end

#| fn work() Result[Void, String] do
#| db = pg.connect(options.unwrap(system.env("DATABASE_URL")))?
#| call Run("drop schema public cascade; create schema public") on db?
sql = "select n from generate_series(1, $1) n"
sum = pg.fold_rows(db, Number, sql, 100_000, 0, (sum, row) -> Ok(sum + row.n))?
io.print(sum)     # => 5000050000
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

- **An `Err`** from your function stops it early.
- **In a transaction**, your function can send other statements to `tx` in between.

`fold_copy` does the same with the output of `copy ... to stdout`, as pieces of bytes. That is good for an export, right into a file or a
response:

```eciton
#| import pg
#| fn work() Result[Void, String] do
#| db = pg.connect(options.unwrap(system.env("DATABASE_URL")))?
#| call Run("drop schema public cascade; create schema public") on db?
sql = "copy (select n from generate_series(1, 3) n) to stdout (format csv)"
size = pg.fold_copy(db, sql, 0, (size, piece) -> Ok(size + bytes.length(piece)))?
io.print(size)     # => 6
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

While a `copy` runs in a transaction, all other statements for its `tx` are an `Err`.
