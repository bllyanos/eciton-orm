# Schema changes

Your structs change with your program, and the tables have to follow, without losing what is in them. A *migration* is a file with the SQL
for one such change. The ORM writes it for you: it compares your structs with those of the last time. You read it, run it, and
commit it. On every database, each migration runs exactly once.

This chapter first shows what you do for a new column, and then what happens with changes that are not that simple.

> Generating migrations needs Tetramorium 0.7. With 0.6, use [`plan`](#comparing-with-a-database).

## Setting it up

```sh
$ terium do orm.init
wrote scripts/generate.terium
wrote scripts/migrate.terium
wrote migrations/schema.json
```

These are two [scripts](https://terium.editiano.com/guide/tools.html#scripts) of your project, which are yours to change. One writes migrations,
and the other one runs them. If your project uses the package `pg`, they are for PostgreSQL, and otherwise for SQLite.

Add your structs to the list in `scripts/generate.terium`. A table that others refer to comes before them:

```terium
import orm
#| struct Book do
#|   id: Int
#|   title: String
#| end

TABLES = [
  orm.schema(Book),
]

fn main(), do: orm.generate("migrations", SQLite, TABLES)
```

The first migration makes all tables:

```sh
$ terium do generate
+ books
wrote migrations/0001_books.sql
$ terium do migrate
applied 1
```

## Adding a column

**1. Change the struct.** Books get a rating:

```terium
struct Book do
  id: Int
  title: String
  stars: Int = 0
end
#| fn main(), do: io.print(Book(id: 1, title: "Emma"))
```

**2. Generate the migration.** This needs no database:

```sh
$ terium do generate
+ books.stars
wrote migrations/0002_books_stars.sql
```

**3. Read it**, and change it if you want something else:

```sql
alter table "books" add column "stars" integer not null default 0;
```

**4. Run it** on your computer:

```sh
$ terium do migrate
applied 1
```

**5. Commit everything together**: the struct, the SQL, and `migrations/schema.json`. That file describes the tables after the last
migration, and is what the next `generate` compares with. Do not change it yourself.

## On the server

Let `terium build` put the script into the executable, with all migrations:

```toml
[build]
scripts = ["migrate"]
```

```sh
terium build . server
./server do migrate     # only runs what this database has not seen
./server
```

`scripts/migrate.terium` opens the database that the environment variable `DATABASE` names, or `DATABASE_URL` for PostgreSQL. It exits
with code 1 if a migration fails, so a deployment can stop there.

## When it asks or refuses

**A field with a new name** looks like one that is gone and one that is new, so it asks:

```sh
$ terium do generate
Is `name` a new name for `books.title`? [y/n] y
~ books.title -> name
wrote migrations/0003_books_title_to_name.sql
```

Where nobody can answer, say it with `terium do generate --rename books.title=name`. A renamed struct works the same way, with
`--rename books=novels`.

**A field that is gone** does not delete anything. The column stays, and you get a note. Drop it when you are sure:

```sh
terium do generate --drop books.shelf
```

**A column that rows need a value for** is refused, because there may be rows already. Give the field a default, or make it an `Option`.

Here is what happens with every change:

| A change | |
| --- | --- |
| a new struct | a new table |
| a new field that is an `Option`, or has a number, a Bool or a String as its default | a new column |
| any other new field | is refused, as the rows that are there need a value |
| another name | it asks |
| a field or a struct that is gone | stays in the database, unless you use `--drop` |
| `@orm.Index`, with or without | the index is created or dropped |
| a new `@orm.Unique` | a unique index, which fails if there are duplicates |
| `@orm.Unique` is gone | the index is dropped. SQLite refuses if the table was created with it |
| a field that became an `Option` | is changed in PostgreSQL, and refused in SQLite |
| another type, another key, a field that is no longer an `Option` | is refused |

Changes of defaults and of the `References` of columns that exist are not noticed.

### Writing SQL yourself

If `generate` refuses something that you do want, use `--by-hand`. The file then has a line with `TODO` for each step that is missing,
and `migrate` does not run until you have replaced them:

```sql
-- books.pages is new, and the rows that are there need a value for it. ...
TODO: write this step;
```

SQLite cannot change a column that exists. It takes a new table, copying the rows, and dropping the old one, all in one migration.

## Working with others

- **Never change a migration that another database has seen.** `migrate` notices, and stops. Add a new one instead.
- **Two people made a migration at the same time.** Git shows a conflict in `schema.json`, or `generate` finds two files with the same number.
  Keep the one that is on the main branch with its `schema.json`, delete your own file, and generate it again.
- **In CI**, `terium do generate --check` fails if somebody changed a struct and forgot the migration.

## If you already have migrations

Say your folder has files that you wrote yourself, and they lead to the structs that you have now. This writes only `schema.json`, and the
next change is generated:

```sh
terium do generate --baseline
```

It believes you. To be sure, [compare a database](#comparing-with-a-database) with your structs first.

## Steps in the program

Without files, the steps can also be a list in your program that only ever grows. `migrate_folder` does the same with the files of a folder.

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

## Comparing with a database

`plan` compares the tables that are really there with your structs, and returns what is missing.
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

- **A step never deletes anything.** `plan_with_drops` also drops columns without a field, with all that is in them.
- **To keep the name of a column** although the field has another one, use `@orm.Name("the_old_one")`.
- **Not compared** are defaults, the `References` of columns that exist, and tables without a struct.

## A test that nothing is missing

This test does the same as `generate --check`, and it also proves that the SQL works, as it runs it:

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
