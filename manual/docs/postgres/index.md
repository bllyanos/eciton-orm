# PostgreSQL

The package `tetramorium-pg` is a client for PostgreSQL that is written in Tetramorium itself, so there is no C library to install. The ORM uses it, and you can
use it alone. This part is about the client.

```sh
$ terium add github.com/bllyanos/tetramorium-pg
```

The module is called [`pg`](../modules/pg.md).

## Connecting

```terium
#| import pg
#| fn work() Result[Address[Pool], String] do
db = pg.connect("postgres://app:secret@localhost:5432/shop")?
#|   Ok(db)
#| end
#| fn main(), do: io.print(results.is_ok(work()))
```

`connect` returns a **pool**: up to ten connections that all actors of your program share. Each statement takes a free one, and gives it back.
If none is free, it waits in a queue. If a connection breaks, the next statement opens a new one.

So connect once, when the program starts, and pass the address around. Do not connect for each request.

## The URL

`postgres://name:password@host:port/database`, and then parameters after a `?`, with `&` between them:

| | |
| --- | --- |
| `sslmode=require` | encrypts the connection. **The certificate is always verified**, like `verify-full` in other clients |
| `sslrootcert=ca.pem` | a file with the root certificates to trust, in place of those of the system |
| `pool=20` | how many connections there can be. They are opened when they are needed |
| `statement_timeout=5000`, `application_name=shop`, ... | any run-time parameter of PostgreSQL |

- **Without `sslmode` nothing is encrypted.** That is fine on the same machine, and nowhere else.
- **Passwords** use SCRAM-SHA-256. The old MD5 is refused, and a password in clear text is only sent over TLS.
- **The URL holds a password**, so it belongs into the environment, and not into your code:

```terium
#| import pg
#| fn work() Result[Address[Pool], String] do
db = pg.connect(system.env("DATABASE_URL") |> options.unwrap_or("postgres://app:secret@localhost/shop"))?
#|   Ok(db)
#| end
#| fn main(), do: io.print(results.is_ok(work()))
```

## Under a supervisor

`pg.connect` ends the pool together with the actor that called it. In a larger program it can be the child of a
[supervisor](https://terium.editiano.com/guide/supervision.html), with the settings that `pg.settings(url)` reads from a URL.

## How large should the pool be?

Smaller than you think. PostgreSQL has a process for each connection, and allows 100 of them by default, for all programs together. Ten connections
with statements of 5 ms are 2,000 statements per second. If statements wait for a connection, look for slow ones first.
