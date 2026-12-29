# Errors

An `Err` is a string with what PostgreSQL said, and its error code at the end. `pg.code` takes the code out of it, so your program can
decide what to do:

```terium
#| import pg
fn sign_up(db: Address[Pool], name: String) String do
  match call Run("insert into users (name) values ($1)", name) on db do
    Ok(_) -> "welcome"
    Err(why) -> if pg.code(why) == Some("23505") do "this name is taken" else "sorry, try again later" end
  end
end

#| fn work() Result[Void, String] do
#| db = pg.connect(options.unwrap(system.env("DATABASE_URL")))?
#| call Run("drop schema public cascade; create schema public") on db?
#| call Run("create table users (id bigserial primary key, name text not null unique)") on db?
io.print(sign_up(db, "ada"))     # => welcome
io.print(sign_up(db, "ada"))     # => this name is taken
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

It works with the errors of the ORM too. These codes are worth knowing:

| | |
| --- | --- |
| `23505` | a value that has to be unique is there already |
| `23503` | a foreign key leads nowhere, or somebody still refers to this row |
| `23502` | NULL in a column that does not allow it |
| `23514` | a `check` of the table said no |
| `40001`, `40P01` | two transactions were in each other's way. Try the whole transaction again |
| `57014` | the statement was cancelled, for example by `statement_timeout` |

[The full list](https://www.postgresql.org/docs/current/errcodes-appendix.html) is in the documentation of PostgreSQL.

## Lost connections

If a connection breaks, the next statement opens a new one, and you notice nothing. What was going on at that moment is an `Err`, and
**nobody knows whether it was executed**. So the client never repeats it by itself. If you want to, make sure that twice does no harm: a
unique key that you generate before the insert is the usual way.
