# Reading and writing rows

This chapter is about single rows: storing one, finding it by its key, changing it, and removing it. From here on, `Author` and
`Book` are the structs of [the last chapter](models.md), and `db` is an open database with their tables.

## Inserting

The database makes the `id`, so a row that is not stored yet needs a struct without one:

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
#| fn main(), do: io.print(results.is_ok(work()))
#| fn work() Result[Void, String] do
#| db = sqlite.open(":memory:")?
#| orm.create(db, Author)?
#| orm.create(db, Book)?
author = orm.insert(db, Author, NewAuthor(name: "Octavia Butler", born: Some(1947)))?
io.print(author.id)
#|   Ok()
#| end
```

`insert` takes the table, and a row for it. The row can be any struct whose fields are columns of that table, and what comes
back is the whole `Author` as it is stored. Two rules make that comfortable:

- **What the struct leaves out** gets the default of its column. `NewAuthor` has no `id`, so the database counts on.
- **If you know the key yourself**, use the full struct: `orm.insert(db, Author, Author(id: 7, name: "Homer", born: None))`.

## Finding by the key

`find` returns an `Option`, as there may be no such row:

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
match orm.find(db, Author, 1)? do
  Some(author) -> io.print(author.name)     # => Ursula K. Le Guin
  None -> io.print("nobody has this number")
end
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

## Updating

Values never change in Tetramorium. So you make a new one using `with`, and store that:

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
book = orm.find(db, Book, 1)? |> options.unwrap
cheaper = orm.update(db, book with (price: Decimal("9.50")))?
io.print(cheaper.title, cheaper.price)     # => A Wizard of Earthsea 9.50
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

`update` writes **all columns** of the row with this key. If somebody else changed another column since you read it, their change is
lost. To change one column of a row that many want to change at once, count in the database, with
[a statement of your own](sql.md#whole-statements):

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
#| fn work() Result[Int, String] do
#| db = sqlite.open(":memory:")?
#| orm.create(db, Author)?
#| orm.create(db, Book)?
#| for (name, born) in [("Ursula K. Le Guin", Some(1929)), ("Octavia Butler", Some(1947)), ("Homer", None)] do
#|   orm.insert(db, Author, NewAuthor(name:, born:))?
#| end
#| for (title, author, year, price) in [("A Wizard of Earthsea", 1, 1968, "12.00"), ("The Dispossessed", 1, 1974, "14.50"), ("Kindred", 2, 1979, "11.00"), ("Fledgling", 2, 2005, "16.00")] do
#|   orm.insert(db, Book, NewBook(title:, author:, year:, price: strings.parse_decimal(price) |> options.unwrap))?
#| end
call Run("update books set year = year + 1 where id = ?", 1) on db?
#| Ok(options.unwrap(orm.find(db, Book, 1)?).year)
#| end
#| fn main(), do: io.print(results.unwrap(work()) == 1969)
```

It is an `Err` if no row has that key:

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
nobody = Author(id: 99, name: "?", born: None)
io.print(orm.update(db, nobody))     # => Err("there is no row in authors with this id")
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

## Deleting

`delete` returns whether the row was there:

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
io.print(orm.delete(db, Book, 1)?)     # => true
io.print(orm.delete(db, Book, 1)?)     # => false
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

To delete many rows, make a query for them, and end it with [`delete_all`](queries.md#counting-and-deleting).

## When the database says no

Constraints hold for everybody, also for the next program that uses this database. What breaks one is an `Err`, and the row is
not stored:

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
same = NewBook(title: "Kindred", author: 2, year: 2003, price: Decimal("12"))
io.print(orm.insert(db, Book, same) |> results.is_err)                     # => true

lost = NewBook(title: "Another", author: 99, year: 2003, price: Decimal("12"))
io.print(orm.insert(db, Book, lost) |> results.is_err)                     # => true
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

The first title is there already, and nobody has the number 99. With PostgreSQL, [`pg.code`](../postgres/errors.md) says which rule it
was.
