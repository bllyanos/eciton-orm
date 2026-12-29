# SQLite

SQLite is a whole database in one file. It is a part of Tetramorium, in the module [`sqlite`](../library/sqlite.md), so there is no server, no
password, and nothing to install. The [guide](../guide/start.md) uses it all along, through the ORM. This part is about the database itself, which you
can also use on its own.

## Opening

```terium
#| fn work() Result[Void, String] do
db = sqlite.open("shop.db")?
#|   call Close on db
#|   Ok()
#| end
#| fn main(), do: io.print(results.is_ok(work()))
```

- **The file is created** if it does not exist, and so is nothing else: the folder has to be there.
- **`":memory:"`** is a database without a file. It is empty, and gone when it closes. That is what [tests](../guide/testing.md) want.
- **It closes with the actor that opened it.** So open it in `main`, or in an actor that lives as long as the program.

## One address for everybody

`db` is the address of an actor. Every other actor can use it at the same time, and you never lock anything:

- **One writes at a time, and up to four read meanwhile.** A slow query does not hold up the others.
- **What one actor sends is executed in order**, so it always reads its own writes.
- **Who waits too long gets an `Err`**, and the statement is not executed at all. A `call` waits 5 seconds, and
  `call Query(...) on db within 60_000` longer.

## What is switched on

| | |
| --- | --- |
| Write-ahead log | readers do not wait for the writer. That makes two more files beside the database, `shop.db-wal` and `shop.db-shm` |
| `synchronous = normal` | after a power failure the last changes can be missing, but the file is not damaged. `call Run("pragma synchronous = full") on db` waits for the disk each time |
| Foreign keys | are enforced, which plain SQLite does not do |

Next: [Statements and types](statements.md).
