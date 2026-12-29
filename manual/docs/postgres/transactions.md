# Transactions

`pg.transaction` works like that of SQLite, and [the guide](../guide/transactions.md) explains the idea:

```terium
#| import pg
fn move(db: Address[Pool], from: Int, to: Int, sum: Int) Result[Int, String] do
  pg.transaction(db, tx -> do
    call Run("update accounts set amount = amount - $1 where id = $2", (sum, from)) on tx?
    call Run("update accounts set amount = amount + $1 where id = $2", (sum, to)) on tx
  end)
end

#| fn work() Result[Void, String] do
#| db = pg.connect(options.unwrap(system.env("DATABASE_URL")))?
#| call Run("drop schema public cascade; create schema public") on db?
#| call Run("create table accounts (id int primary key, amount int not null check (amount >= 0)); insert into accounts values (1, 50), (2, 0)") on db?
io.print(move(db, 1, 2, 30))                      # => Ok(1)
io.print(move(db, 1, 2, 30) |> results.is_err)    # => true
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

The second time there are only 20 left. The table forbids less than zero, so nothing happens at all.

- **It is committed after an `Ok`**, and rolled back after an `Err`, a crash, or a statement that failed, even if you ignored
  its `Err`.
- **Only what is sent to `tx` belongs to it.** What is sent to `db` goes through another connection, and does not even see the changes yet.
- **`pg.transaction(tx, ...)`** is a nested one, a *savepoint*. It can be rolled back on its own.
- **It keeps a connection** until it is over. Ten long transactions at once, and everybody else waits.

## Who changes it first

Two transactions can read the same row, and then both change it, based on what they read. One change is lost. `for update` reserves the
rows until the end of the transaction, so the second one waits, and then reads the new value:

```terium
#| import pg
fn buy(db: Address[Pool], seat: Int, name: String) Result[Int, String] do
  pg.transaction(db, tx -> do
    buyer: Option[Option[String]] = call First("select buyer from seats where id = $1 for update", seat) on tx?
    match buyer do
      Some(None) -> call Run("update seats set buyer = $1 where id = $2", (name, seat)) on tx
      Some(Some(_)) -> Err("somebody was faster")
      None -> Err("there is no such seat")
    end
  end)
end

#| fn work() Result[Void, String] do
#| db = pg.connect(options.unwrap(system.env("DATABASE_URL")))?
#| call Run("drop schema public cascade; create schema public") on db?
#| call Run("create table seats (id int primary key, buyer text); insert into seats values (7, null)") on db?
io.print(buy(db, 7, "Ada"))     # => Ok(1)
io.print(buy(db, 7, "Bob"))     # => Err("somebody was faster")
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

Often a single statement is enough, and simpler: `update seats set buyer = $1 where id = $2 and buyer is null` changes one row or none, and
`Run` returns how many.
