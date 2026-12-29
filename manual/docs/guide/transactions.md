# Transactions

Some changes only make sense together. If a sale lowers the stock and writes an invoice, then nobody wants one without the other. A
transaction makes them one: either all of them happen, or none.

A transaction is a function that gets an address, and everything that is sent to it belongs together:

```terium
#| struct Author do
#|   id: Int
#|   name: String
#|   born: Option[Int]
#| end
#| struct NewAuthor do
#|   name: String
#|   born: Option[Int]
#| end
#| struct Book do
#|   id: Int
#|   @orm.Unique
#|   title: String
#|   @orm.Index
#|   @orm.References("authors(id)")
#|   author: Int
#|   year: Int
#|   price: Decimal
#|   in_print: Bool = true
#| end
#| struct NewBook do
#|   title: String
#|   author: Int
#|   year: Int
#|   price: Decimal
#| end
#| fn work() Result[Void, String] do
#| db = sqlite.open(":memory:")?
#| orm.create(db, Author)?
#| orm.create(db, Book)?
result: Result[Book, String] = sqlite.transaction(db, tx -> do
  author = orm.insert(tx, Author, NewAuthor(name: "Mary Shelley", born: Some(1797)))?
  orm.insert(tx, Book, NewBook(title: "Frankenstein", author: author.id, year: 1818, price: Decimal("8")))
end)
io.print(result |> results.is_ok)                 # => true
io.print(orm.from(Author) |> orm.count(db)?)      # => 1
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

- **It is committed if the function returns an `Ok`.** After an `Err` or a crash it is rolled back, as if nothing had happened.
  As `?` returns the first `Err`, a failure in the middle needs no extra code.
- **Use `tx` inside, and not `db`.** What is sent to `db` does not belong to the transaction.
- **All functions of the ORM take `tx`**, just like `db`.

With PostgreSQL it is `pg.transaction(db, tx -> ...)`. Everything else is the same.

## Rolling back

Here the second insert fails, as the title is there already, and so the author is gone too:

```terium
#| struct Author do
#|   id: Int
#|   name: String
#|   born: Option[Int]
#| end
#| struct NewAuthor do
#|   name: String
#|   born: Option[Int]
#| end
#| struct Book do
#|   id: Int
#|   @orm.Unique
#|   title: String
#|   @orm.Index
#|   @orm.References("authors(id)")
#|   author: Int
#|   year: Int
#|   price: Decimal
#|   in_print: Bool = true
#| end
#| struct NewBook do
#|   title: String
#|   author: Int
#|   year: Int
#|   price: Decimal
#| end
#| fn work() Result[Void, String] do
#| db = sqlite.open(":memory:")?
#| orm.create(db, Author)?
#| orm.create(db, Book)?
#| for (name, born) in [("Ursula K. Le Guin", Some(1929)), ("Octavia Butler", Some(1947)), ("Homer", None)] do
#|   orm.insert(db, Author, NewAuthor(name:, born:))?
#| end
#| for (title, author, year, price) in [("A Wizard of Earthsea", 1, 1968, "12.00"), ("The Dispossessed", 1, 1974, "14.50"), ("Kindred", 2, 1979, "11.00"), ("Fledgling", 2, 2005, "16.00")] do
#|   orm.insert(db, Book, NewBook(title:, author:, year:, price: strings.parse_decimal(price) |> options.unwrap))?
#| end
before = orm.from(Author) |> orm.count(db)?
result: Result[Book, String] = sqlite.transaction(db, tx -> do
  author = orm.insert(tx, Author, NewAuthor(name: "Somebody", born: None))?
  orm.insert(tx, Book, NewBook(title: "Kindred", author: author.id, year: 2020, price: Decimal("8")))
end)
io.print(result |> results.is_err)     # => true
after = orm.from(Author) |> orm.count(db)?
io.print(after == before)              # => true
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

You can also return an `Err` yourself, if you find out in the middle that something is not allowed.

## Transactions in transactions

`sqlite.transaction(tx, ...)` with the address of a transaction makes a nested one, which can be rolled back on its own while the outer one
goes on. So a function can use a transaction without knowing whether its caller has one.

## Keep them short

A transaction holds locks. In SQLite, everybody else who wants to write waits until it is over. So do slow things before or after it, like
calling another server or hashing a password. What has to follow a commit for sure, like sending a mail, belongs into a
[job](https://terium.editiano.com/guide/storage.html#jobs) that is added inside the transaction.
