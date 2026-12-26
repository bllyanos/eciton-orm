# sworm

An experimental ORM for [swarm](https://github.com/bllyanos/swarmlang), with SQLite and PostgreSQL. Structs are tables, and
rows are values of them. Everything can still change.

```sh
swarm add git@github.com:bllyanos/sworm.git
```

```swarm
import io
import sqlite
import sworm

struct User do
  id: Int
  name: String
  @sworm.Unique
  email: String
  age: Option[Int]
end

struct NewUser do
  name: String
  email: String
  age: Option[Int]
end

fn work() Result[Void, String] do
  db = sqlite.open("app.db")?
  sworm.create(db, User)?

  ada = sworm.insert(db, User, NewUser(name: "ada", email: "ada@example.com", age: Some(36)))?
  sworm.update(db, ada with (age: Some(37)))?

  adults = sworm.from(User) |> sworm.where(User.age |> sworm.at_least(18)) |> sworm.order_by(User.name) |> sworm.all(db)?
  for user in adults do
    io.print(user.name, user.age)
  end
  Ok()
end

fn main() do
  match work() do
    Ok() -> io.print("done")
    Err(why) -> io.print(why)
  end
end
```

## With PostgreSQL

Everything works the same with the pool of [swarm-pg](https://github.com/bllyanos/swarm-pg):

```sh
swarm add git@github.com:bllyanos/swarm-pg.git
```

```swarm
db = pg.connect("postgres://app:secret@localhost/shop")?
sworm.create(db, User)?
```

sworm itself does not need that package, so whoever only uses SQLite does not get it.

| A field | SQLite | PostgreSQL |
| --- | --- | --- |
| `Int` | `integer` | `bigint` |
| `Float` | `real` | `double precision` |
| `Bool` | `integer` | `boolean` |
| `Decimal` | `text` | `numeric` |
| `String` | `text` | `text` |
| `Bytes` | `blob` | `bytea` |
| `List[Int]` | | `bigint[]` |

A key that is a whole number comes from the database. For PostgreSQL that is an identity.

## What there is

| | |
| --- | --- |
| `create(db, User)` | makes the table if it is not there |
| `migrate(db, [...])` | does each step of SQL that this database has not seen, once |
| `insert(db, User, row)` | adds a row, and gives it back with its `id` |
| `find(db, User, id)` | the row with this key, or `None` |
| `update(db, user)` | writes all fields of a row |
| `delete(db, User, id)` | takes a row away |
| `from(User)` | begins a question: `where`, `order_by`, `order_by_desc`, `limit`, `skip` |
| `all`, `first`, `count`, `delete_all` | ask it |
| `grouped(posts, Post.author, ids, db)` | the rows of many others at once, with one statement |
| `sql(query)` | shows what a question does |

- **Notes for a struct:** `@sworm.Table("people")`, `@sworm.Key`, `@sworm.Unique`,
  `@sworm.References("users(id)")`, and `@sworm.Name("created_at")` for the name of a column.
- **Values go in places** of the SQL, never into its text.
- **Transactions** are those of `sqlite` and `pg`: hand `tx` over instead of `db`.
- **A step of `migrate` counts as a whole or not at all.** If one fails, those before it stay. In a
  transaction, `pg.transaction(db, tx -> sworm.migrate(tx, steps))`, all of them count together.

## Conditions

They come from fields, so a wrong name, a value of another type or the field of another struct is a
mistake when the program is compiled:

```swarm
sworm.from(User)
  |> sworm.where(User.age |> sworm.at_least(18))
  |> sworm.where(sworm.any_of([User.name |> sworm.like("a%"), sworm.is_null(User.email)]))
  |> sworm.order_by_desc(User.age)
  |> sworm.all(db)?
```

| | |
| --- | --- |
| `equals`, `not_equals` | `not_equals` is true for a NULL too |
| `more_than`, `at_least`, `less_than`, `at_most`, `between` | |
| `one_of([1, 2])` | with an empty list there are no rows |
| `like("a%")` | SQLite takes `a` and `A` for the same here, and PostgreSQL does not |
| `is_null(User.age)`, `is_not_null(User.age)` | |
| `all_of([...])`, `any_of([...])`, `none_of([...])` | conditions together |

For everything else there is SQL: `where_sql("lower(name) = ?", "ada")` and `order_by_sql("lower(name), id desc")`.
A place for a value is a `?` with both databases, and `??` is the `?` that PostgreSQL has for `jsonb`.
A wrong name in there is an `Err` from the database.

A Decimal is kept as a text in SQLite, and compared as a number there with about 15 digits.

## What there is not

- Joins. `grouped` does what most of them are for, and `sqlite` and `pg` take any SQL.
- Changes of a table that is there already. Write them as a step for `migrate`.
- A Decimal with many digits as a value of `where_sql`. About 15 of them count. With fields all of them
  do in PostgreSQL.
- Newtypes in tables. Such a field is kept as a text, whatever is in it.

## Working on it

```sh
swarm test       # with SQLite
./test.sh        # and with a PostgreSQL in Docker too
```

A version is a tag: `git tag v0.4.0`, with the same number in `swarm.toml`.
