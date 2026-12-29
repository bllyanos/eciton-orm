# SQLite in production

A file on the disk of one machine is a fine database for a real service, if you know three things about it.

## Where the file is

- **On a local disk.** Network drives lie about locks, and that can damage the file.
- **In a folder of its own** that the program can write to, as `shop.db-wal` and `shop.db-shm` appear beside it.
- **In a container, on a volume.** Otherwise the next version of your program begins with an empty shop.

## Backups

**Do not copy the file** while the program runs: the newest changes are in the `-wal` file, and the copy can be damaged. Let SQLite write a
copy, which works at any time:

```terium
fn backup(db: Address[Database], file: String) Result[Int, String] do
  call Run("vacuum into ?", file) on db within 600_000
end
#| fn main(), do: io.print("fine")
```

The new file must not exist yet, so put the time into its name. It is complete once this returned an `Ok`. Then copy it to another machine, and try
from time to time whether you can restore it. [Backups](https://terium.editiano.com/guide/trouble.html#backups) in the book of Tetramorium says
how, step by step.

## Making it fast

- **An index for every condition that is used often.** `@orm.Index` before the field makes one. To see whether a query uses it, ask with
  `explain query plan`:

```terium
#| fn work() Result[Void, String] do
#| db = sqlite.open(":memory:")?
#| call Run("create table books (id integer primary key, title text not null, year integer)") on db?
#| call Run("create index books_year_index on books (year)") on db?
plan: List[(Int, Int, Int, String)] = call Query("explain query plan select * from books where year = 1979") on db?
io.print(plan |> lists.map(row -> row[3]))
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

```output
["SEARCH books USING INDEX books_year_index (year=?)"]
```

  `SEARCH` is good, and `SCAN` means that it reads the whole table.
- **Many inserts belong into one transaction.** Alone, each of them is written to the disk on its own.
- **Keep transactions short**, as there is only one writer.

## When it is not enough

If a second machine has to write, or the writers wait for each other all the time, it is time for [PostgreSQL](../postgres/index.md).
[Which database?](../guide/databases.md) says what changes in your program.
