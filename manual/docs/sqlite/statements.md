# Statements and types

A database takes three messages, and all of them return a `Result`:

| | returns |
| --- | --- |
| `call Run(sql, values) on db` | the number of changed rows |
| `call Query(sql, values) on db` | all rows |
| `call First(sql, values) on db` | the first row, or `None` |

```terium
#| fn work() Result[Void, String] do
#| db = sqlite.open(":memory:")?
call Run("create table books (id integer primary key, title text not null, year integer)") on db?
call Run("insert into books (title, year) values (?, ?)", ("Kindred", 1979)) on db?

titles: List[String] = call Query("select title from books where year > ?", 1900) on db?
io.print(titles)                       # => ["Kindred"]
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

The type on the left is important: it says what a row is.

## Values

**Never build SQL out of values.** Write a `?`, and pass the value beside it:

- a tuple or a list fills every `?` in its order,
- a single value fills the only one,
- a struct or a map fills names: `values (:title, :year)`.

## Rows

| A row is read as | |
| --- | --- |
| a struct | by the names of the columns |
| a tuple | by their order |
| anything else | if there is only one column |
| a tuple of structs | from columns like `0.id` and `1?.id`, for [joins](../guide/sql.md#joins-of-your-own) |

```terium
#| fn work() Result[Void, String] do
#| db = sqlite.open(":memory:")?
#| call Run("create table books (id integer primary key, title text not null, year integer)") on db?
#| call Run("insert into books (title, year) values (?, ?)", ("Kindred", 1979)) on db?
both: List[(String, Int)] = call Query("select title, year from books") on db?
io.print(both)                         # => [("Kindred", 1979)]

count: Option[Int] = call First("select count(*) from books") on db?
io.print(count)                        # => Some(1)
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

A row that does not fit is an `Err`, for example if there is a NULL and the type has no `Option`.

## Types

| Tetramorium | SQLite |
| --- | --- |
| `Int` | `integer` |
| `Float` | `real` |
| `Bool` | `integer`, 0 or 1 |
| `Decimal` | `text`. `sum` and `<` in SQL count with about 15 digits |
| `String`, and sum types without fields | `text` |
| `Bytes` | `blob` |
| `None` | NULL |

SQLite itself is generous about types: a column that is an `integer` accepts the text `"abc"`. End your tables with `strict`, as in
`create table books (...) strict`, and it does not. The ORM leaves that out, as only its own structs write there.

## Transactions

```terium
fn move(db: Address[Database], from: Int, to: Int) Result[Int, String] do
  sqlite.transaction(db, tx -> do
    call Run("update accounts set sum = sum - ? where id = ?", (10, from)) on tx?
    call Run("update accounts set sum = sum + ? where id = ?", (10, to)) on tx
  end)
end
```

[Transactions](../guide/transactions.md) in the guide says how they work. They are the same with and without the ORM.

## More of the standard library

Two modules keep their data in a database of `sqlite`, beside your tables, and take part in your transactions:

- [`kv`](https://terium.editiano.com/guide/storage.html#key-value-store) is a typed store for keys and values: settings, sessions, counters. It can tell
  an actor when something changes.
- [`jobs`](https://terium.editiano.com/guide/storage.html#jobs) is a queue for work that must not get lost, like sending mails.
