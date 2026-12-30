# Notifications

PostgreSQL can tell your program that something happened, so nobody has to ask every second. `pg.listen` subscribes an actor to channels, and `pg.notify`
sends to one:

```eciton
import pg

actor Orders do
  on Notified(_: String, id: String), do: io.print("a new order:", id)
  on Missed, do: io.print("look at the table again")
end

#| fn work() Result[Void, String] do
#| db = pg.connect(options.unwrap(system.env("DATABASE_URL")))?
#| call Run("drop schema public cascade; create schema public") on db?
pg.listen(db, ["orders"], spawn Orders())?
pg.notify(db, "orders", "17")?
#|   time.sleep(300)
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

```output
a new order: 17
```

It does not matter which program sends it. So several machines that share a database can tell each other what is new.

- **In a transaction**, `pg.notify(tx, ...)` is delivered when it is committed, and never after a rollback.
- **Nothing is kept.** Who is not connected at that moment misses it. After a lost connection the client connects again by itself, and
  sends `Missed` to your actor.
- **So a notification is only a hint.** Store what matters in a table, send its key, and read the table after `Missed`.
- **A slow actor** only holds up itself.
- **It uses one connection more** than the pool has.
- The text can have 8,000 bytes, and the name of a channel 63. Names are case-sensitive.

It ends with the actor or the pool, or with `cast Close on` the address that `pg.listen` returned.

> This does not work through PgBouncer in its transaction mode, as the connection has to stay the same.
