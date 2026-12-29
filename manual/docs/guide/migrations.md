# Schema changes

Your structs change with your program, and the tables have to follow, without losing what is in them. That happens in *steps*: a
list of SQL that only ever grows. Every database remembers which steps it has seen, and executes the rest.

## Steps

```terium
STEPS = [
  "create table authors (id integer primary key, name text not null)",
  "alter table authors add column born integer",
]

#| fn work() Result[Void, String] do
db = sqlite.open(":memory:")?
io.print(orm.migrate(db, STEPS)?)     # => 2
io.print(orm.migrate(db, STEPS)?)     # => 0
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

`migrate` returns how many steps it applied. Call it when the program starts, before anything else uses the database.

- **Only add steps at the end.** Never change or remove one that a database has seen: `migrate` notices, and returns an `Err`.
- **Each step is atomic.** If one fails, those before it stay, and the next call goes on from there.
- **For all or nothing**, call it in a transaction: `sqlite.transaction(db, tx -> orm.migrate(tx, STEPS))`.
- A step can hold several statements, separated by `;`. Changing rows is fine too.

The steps are stored in the table `orm_steps`.

> Do not use `orm.create` and `orm.migrate` for the same table. `create` is good for tests, experiments, and tables that never change.

## Let `plan` write them

You do not have to write that SQL yourself. `plan` compares the tables that are there with your structs, and returns what is missing.
Say a book gets a rating, and is often looked up by its year. The column `shelf` is left over from an earlier version:

```terium
#| import orm
#| import sqlite
struct Book do
  id: Int
  title: String
  @orm.Index
  year: Int
  stars: Int = 0
end

#| fn work() Result[Void, String] do
#| db = sqlite.open(":memory:")?
#| call Run("create table books (id integer primary key, title text not null, year integer not null, shelf text)") on db?
changes = orm.plan(db, [orm.schema(Book)])?
io.print(orm.show(changes))
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

```output
-- books.shelf is in no field. `plan_with_drops` drops it, with all that is in it
alter table "books" add column "stars" integer not null default 0;
create index "books_year_index" on "books" ("year");
```

**It changes nothing.** Read what it says, and put the SQL into the next step. The line with `--` is a *hint*: something that you
have to decide yourself.

With an empty database, `plan` returns the statements for all tables, so it writes the first step too. Give it all of your structs in
one list, and tables that others refer to first.

## What it does, and what it leaves to you

| A change | |
| --- | --- |
| a new struct | a step |
| a new field that is an `Option`, or has a number, a Bool or a String as its default | a step |
| any other new field | a step if the table is empty. Otherwise a hint, as the rows that are there need a value |
| `@orm.Unique`, `@orm.Index` | a step. `Unique` fails if there are duplicates |
| a field that became an `Option` | a step in PostgreSQL, a hint in SQLite |
| another type, another key, a field that is no longer an `Option` | a hint |
| a column without a field | a hint |

- **A step never deletes anything.** If columns without a field should go, with all that is in them, use `plan_with_drops`.
- **A renamed field** looks like one that is gone and one that is new. The hint has the SQL for renaming. To keep the column as it is, use
  `@orm.Name("the_old_one")`.
- **SQLite cannot change a column.** It takes a new table, copying the rows, and dropping the old one, all in one step.
- **Not compared** are defaults, the `References` of columns that exist, and tables without a struct.

## Steps as files

SQL is nicer to read in files. `assets.folder` puts a folder into the program when it is compiled, so there is nothing to copy to
the server:

```
migrations/
  001_first.sql
  002_born.sql
src/
  main.terium
```

```terium
import assets
#| import orm
#| import sqlite

MIGRATIONS = assets.folder("migrations")

fn steps() List[String] do
  maps.values(MIGRATIONS) |> lists.map(sql -> strings.from_bytes(sql) |> results.unwrap)
end

fn main() do
  db = sqlite.open(":memory:") |> results.unwrap
  io.print(orm.migrate(db, steps()))     # => Ok(2)
end
```

They are executed in the order of their names, so begin those with a number.

## A test that nothing is missing

This test fails as soon as somebody changes a struct and forgets the step:

```terium
#| import assert
#| import orm
#| import sqlite
#| struct Author do
#|   id: Int
#|   name: String
#|   born: Option[Int]
#| end
#| STEPS = ["create table authors (id integer primary key, name text not null)", "alter table authors add column born integer"]
test "the steps lead to the structs" do
  db = sqlite.open(":memory:") |> results.unwrap
  orm.migrate(db, STEPS) |> results.unwrap
  changes = orm.plan(db, [orm.schema(Author)]) |> results.unwrap
  assert.equal(orm.show(changes), "")
end
```
