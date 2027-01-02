# Models

A model is a struct, and nothing else. In this chapter you see how it becomes a table, and how annotations change that.

## From a struct to a table

These two are the bookshop of this guide:

```eciton
struct Author do
  id: Int
  name: String
  born: Option[Int]
end

struct Book do
  id: Int
  @orm.Unique
  title: String
  @orm.Index
  @orm.References("authors(id)")
  author: Int
  year: Int
  price: Decimal
  in_print: Bool = true
end
#| fn main() do
#|   match work() do
#|     Ok() -> io.write("")
#|     Err(why) -> panic(why)
#|   end
#| end
#| fn work() Result[Void, String] do
#|   db = sqlite.open(":memory:")?
#|   orm.create(db, Author)?
#|   orm.create(db, Book)?
#|   for sql in tables(db)? do
#|     io.print(sql + ";")
#|   end
#|   Ok()
#| end
#| fn tables(db: Address[Database]) Result[List[String], String], do: call Query("select sql from sqlite_master where sql is not null") on db
```

`orm.create(db, Author)?` and `orm.create(db, Book)?` execute this in SQLite:

```output
CREATE TABLE "authors" (
  "id" integer primary key,
  "name" text not null,
  "born" integer
);
CREATE TABLE "books" (
  "id" integer primary key,
  "title" text not null unique,
  "author" integer not null references authors(id),
  "year" integer not null,
  "price" text not null,
  "in_print" integer not null default 1
);
CREATE INDEX "books_author_index" on "books" ("author");
```

- **The name of the table** is that of the struct in snake case, with an `s`: `BlogPost` is stored in `blog_posts`.
- **A field is `not null`**, unless it is an `Option`. There is no other way to get a NULL into your program.
- **The field `id` is the primary key.** If it is an integer, the database generates it.
- **The default** of a number or a Bool is also the default of the column.
- **A table that others refer to** has to be created first.

`create` never changes a table that exists. That is what [schema changes](migrations.md) are for.

## Annotations

| | |
| --- | --- |
| `@orm.Table("people")` | another name for the table. It stands before the struct |
| `@orm.Key` | makes this field the primary key, and not `id` |
| `@orm.Name("created_at")` | another name for the column |
| `@orm.Unique` | no two rows can have the same value |
| `@orm.Index` | makes an index, so conditions on this column are fast in a large table |
| `@orm.References("authors(id)")` | a foreign key: the value has to exist there. Actions fit in too, as in `"authors(id) on delete cascade"` |
| `@orm.Json` | stores the whole value as JSON, for [types with parts](#types) |

A table with names from another time could be:

```eciton
@orm.Table("tbl_customer")
struct Customer do
  @orm.Key
  @orm.Name("customer_no")
  number: Int
  @orm.Name("full_name")
  name: String
end

#| fn main() do
io.print(orm.table(Customer))                      # => tbl_customer
io.print(orm.from(Customer) |> orm.order_by(Customer.name) |> orm.sql)
#| end
```

```output
tbl_customer
select "customer_no" as "number", "full_name" as "name" from "tbl_customer" order by "full_name"
```

In your program it is always `Customer.name`, whatever the column is called.

## Types

| Field | SQLite | PostgreSQL |
| --- | --- | --- |
| `Int` | `integer` | `bigint` |
| `Float` | `real` | `double precision` |
| `Bool` | `integer`, 0 or 1 | `boolean` |
| `Decimal` | `text` | `numeric` |
| `String` | `text` | `text` |
| `Bytes` | `blob` | `bytea` |
| `List[Int]` | | `bigint[]` |
| a sum type without fields | `text` | `text` |
| any type with `@orm.Json` | `json text` | `jsonb` |

- **Smaller integers** like `I32` and `U8` get a smaller column in PostgreSQL.
- **A sum type** is stored by the name of its variant, as long as no variant has fields:

```eciton
type Format = Paper | Audio | Digital

struct Edition do
  id: Int
  format: Format
end
#| fn main(), do: io.print(work())
#| fn work() Result[Option[Edition], String] do
#| db = sqlite.open(":memory:")?
#| orm.create(db, Edition)?
#| struct_row(db)?
#| orm.from(Edition) |> orm.where(Edition.format |> orm.equals(Audio)) |> orm.first(db)
#| end
#| fn struct_row(db: Address[Database]) Result[Edition, String], do: orm.insert(db, Edition, Edition(id: 1, format: Audio))
```

- **A sum type whose variants have fields**, a struct or a map needs `@orm.Json` before the field. Then the whole value is JSON in one
  column. [Orders with a sum type](sum-types.md) shows how one asks for its parts, and when separate columns are better:

```eciton
struct Shelf do
  room: String
  number: Int
end

struct Copy do
  id: Int
  @orm.Json
  place: Shelf
end
#| fn main(), do: io.print(work())
#| fn work() Result[Copy, String] do
#| db = sqlite.open(":memory:")?
#| orm.create(db, Copy)?
#| orm.insert(db, Copy, Copy(id: 1, place: Shelf(room: "north", number: 3)))
#| end
```

- **A point in time** is best an `Int`, as `time.now()` returns it: the milliseconds since 1970.
- **Money** is a `Decimal`, and never a `Float`.
- **Newtypes** are not supported yet. Such a field is stored as text, whatever is in it.
