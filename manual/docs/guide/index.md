# Introduction

This ORM maps the structs of a [Tetramorium](https://terium.editiano.com) program to the tables of a database. You write structs and
functions, and it writes the SQL that is always the same: creating tables, inserting, finding, updating, filtering, joining.

It works with two databases:

- **SQLite**, which is part of Tetramorium. The whole database is one file, and there is nothing to install.
- **PostgreSQL**, with the package [`pg`](../postgres/index.md), a client that is written in Tetramorium itself.

## What it is like

- **Structs are the source of truth.** There is no schema file and no code generator. The table of `User` is `users`,
  and its columns are the fields.
- **Queries are checked by the compiler.** `User.age` is a value that knows its table and its type.
- **Rows are plain values.** A row does not remember its database, and nothing is loaded behind your back. A statement
  is sent when you call a function that takes `db`, and at no other time.
- **Errors are values.** Every function that talks to the database returns a `Result`.
- **SQL is not hidden.** Any condition can be [raw SQL](sql.md), and the same `db` takes whole statements.

## What it is not

It does not track changes of objects, has no lazy relations, no callbacks before or after saving, and no validation. For
the last one there is the module [`validations`](https://terium.editiano.com/guide/data.html) of the standard library.

> **It is an experiment.** The API can change with every version, just like that of Tetramorium. These pages are about version 0.8,
> which needs Tetramorium 0.7.

## How to read this

The guide goes from the first table to a web server. All of its examples are about a small bookshop, and run with
SQLite. The parts [SQLite](../sqlite/index.md) and [PostgreSQL](../postgres/index.md) are about the databases themselves,
also without the ORM. If you wonder which one to take, read [Which database?](databases.md) first.

You should know a little Tetramorium. [Its book](https://terium.editiano.com/guide/index.html) begins at zero.
