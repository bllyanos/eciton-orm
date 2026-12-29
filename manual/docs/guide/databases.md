# Which database?

**Begin with SQLite.** It needs no server, no password and no container, and a program with it is one executable and one file. That is enough
for much more than most people think.

**Take PostgreSQL** if one of these is true:

- Your program runs on several machines that share their data.
- Other programs need the same data at the same time.
- Many write at once, for a long time. SQLite has one writer at a time.
- You need what only it has: arrays, `jsonb` with indexes, full-text search in many languages, extensions.

## Differences

The functions of the ORM are the same for both. What is not:

| | SQLite | PostgreSQL |
| --- | --- | --- |
| Where it is | a file, or memory | a server |
| Package | none, it is part of Tetramorium | `tetramorium-pg` |
| Opening | `sqlite.open("shop.db")` | `pg.connect("postgres://...")` |
| Transaction | `sqlite.transaction` | `pg.transaction` |
| Values in your own SQL | `?` | `$1`, `$2` |
| Values in `where_sql` | `?` | `?` |
| `Decimal` | text, compared with about 15 digits | `numeric`, exact |
| `List` fields | | arrays |
| `like` | ignores the case of ASCII letters | respects it |
| NULL in an order | first | last |
| Changing a column | needs a new table | `alter table` |
| Writers | one at a time | many |
| Error codes | | [`pg.code`](../postgres/errors.md) |

## Changing later

A program that only uses the ORM changes one line, and the type of its database: `Address[Database]` becomes `Address[Pool]`. Functions that
take an `Address[Store]` work with both, and with transactions:

```terium
#| import orm
#| struct Book do
#|   id: Int
#|   year: Int
#| end
fn newest(db: Address[Store]) Result[Option[Book], String] do
  orm.from(Book) |> orm.order_by_desc(Book.year) |> orm.first(db)
end
#| fn main() do
#|   db = sqlite.open(":memory:") |> results.unwrap
#|   orm.create(db, Book) |> results.unwrap
#|   io.print(newest(db))
#| end
```

The work is in the rest: the steps of [`migrate`](migrations.md) are SQL for one database, so they are written again. `plan` helps with that. And
the rows have to be copied, for which there is [`pg.copy_in`](../postgres/bulk.md).
