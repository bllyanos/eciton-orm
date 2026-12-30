# Jobs and clusters

Two parts of the standard library get better with a database that several machines share.

## Background jobs

The module [`jobs`](https://eciton.editiano.com/guide/storage.html#jobs) is a queue for work that must not get lost. With a pool in place of a SQLite database, all
machines work on the same queue:

```eciton
#| import jobs
#| import pg
struct Email do
  to: String
end

fn send(email: Email) Result[Void, String] do
  io.print("sending to", email.to)
  Ok()
end

supervisor App(work: Work) do
  restart one
  child jobs.Worker(work, 4)
end

#| fn work() Result[Void, String] do
#| db = pg.connect(options.unwrap(system.env("DATABASE_URL")))?
#| call Run("drop schema public cascade; create schema public") on db?
emails: Queue[Email] = jobs.queue(db, "emails")?
pg.transaction(db, tx -> jobs.add(jobs.within(emails, tx), Email(to: "ada@example.com")))?
spawn App(jobs.work(emails, send))
#|   time.sleep(1500)
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

```output
sending to ada@example.com
```

- **The job is part of the transaction**, so it exists exactly if your other changes do.
- **Each job goes to one worker**, whatever machine it is on. If that one disappears, another takes the job half a minute later.
- **So a job can run twice.** Make it harmless, for example with a key that the other side recognizes.
- **The clock of the database counts**, so those of your machines may differ.

## Nodes that find each other

The nodes of a [cluster](https://eciton.editiano.com/guide/cluster.html) have to know each other's addresses. If all of them use the same database
anyway, it can tell them:

```eciton
#| import cluster
#| import pg
fn join(db: Address[Pool]) Void do
  secret = system.env("CLUSTER_SECRET") |> options.unwrap
  cluster.join(cluster.Settings(find: pg.nodes(db), secret:))
end
#| fn main(), do: io.print("fine")
```

- Every 5 seconds a node writes its address into the table `cluster_nodes`. After 30 seconds without that, it is removed.
- If the database is away for a while, the nodes stay connected. They only cannot find new ones.
- The port is 7000, and `pg.nodes(db, 7001)` takes another one.
- It does not work through PgBouncer, as PostgreSQL then sees the address of that.
