# Statements and types

A pool takes three messages, just like a database of SQLite:

```terium
#| import pg
struct Book do
  id: Int
  title: String
  year: Option[Int]
end

#| fn work() Result[Void, String] do
#| db = pg.connect(options.unwrap(system.env("DATABASE_URL")))?
#| call Run("drop schema public cascade; create schema public") on db?
call Run("create table books (id bigserial primary key, title text not null, year int)") on db?
call Run("insert into books (title, year) values ($1, $2)", ("Kindred", 1979)) on db?

books: List[Book] = call Query("select * from books where year > $1", 1900) on db?
count: Option[Int] = call First("select count(*) from books") on db?
io.print(books, count)
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

```output
[Book { id: 1, title: "Kindred", year: Some(1979) }] Some(1)
```

- **`Run`** returns the number of changed rows. Without values it takes several statements with `;` between them, and all of them
  succeed or none.
- **`Query`** returns all rows, and **`First`** the first one, or `None`.

## Values

Values are `$1`, `$2` and so on, and are sent beside the statement, never in it. A tuple or a list fills them in order, a single value is `$1`, and a
struct or a map fills names like `:title`.

**A list is several values.** To pass an array as one value, put it into another list:

```terium
#| import pg
#| fn work() Result[Void, String] do
#| db = pg.connect(options.unwrap(system.env("DATABASE_URL")))?
#| call Run("drop schema public cascade; create schema public") on db?
found: List[Int] = call Query("select n from generate_series(1, 10) n where n = any($1)", [[2, 4, 40]]) on db?
io.print(found)     # => [2, 4]
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

A statement with values is prepared once for each connection, and used again after that.

## Types

| PostgreSQL | Tetramorium |
| --- | --- |
| `int2`, `int4`, `int8` | `Int` |
| `float4`, `float8` | `Float` |
| `numeric` | `Decimal`, exact |
| `bool` | `Bool` |
| `timestamptz`, `timestamp` | `Int`, like `time.now()`. `created::text` gives a string |
| `json`, `jsonb` | any type that fits, or `Json` |
| `bytea` | `Bytes` |
| arrays, like `int[]` | `List` |
| all others, like `text`, `uuid`, `date` and enums | `String`, or a sum type whose variants have no fields |
| NULL | `None` |

A column of `jsonb` can go right into the field of a struct:

```terium
#| import pg
struct Size do
  pages: Int
  weight: Float
end

struct Parcel do
  title: String
  size: Size
end

#| fn work() Result[Void, String] do
#| db = pg.connect(options.unwrap(system.env("DATABASE_URL")))?
#| call Run("drop schema public cascade; create schema public") on db?
#| call Run("""create table parcels (title text, size jsonb); insert into parcels values ('Kindred', '{"pages": 287, "weight": 0.3}')""") on db?
parcels: List[Parcel] = call Query("select title, size from parcels") on db?
io.print(parcels |> lists.map(p -> p.size.pages))     # => [287]
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

If a column has another name than the field, put `@pg.Name("created_at")` before the field. With the ORM, use `@orm.Name`.

## Time limits

A `call` waits 5 seconds, as always in Tetramorium. After that your program goes on, **but the server is still working** on the statement. Two things
help:

- `call Query(...) on db within 60_000` waits longer, for a report that takes its time.
- `?statement_timeout=5000` in the URL makes PostgreSQL stop it.
