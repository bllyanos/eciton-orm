# Raw SQL

An ORM that tries to do everything ends up as a second SQL that is harder to learn. This one covers what is common. For the rest you write
SQL, in as small a part as you need.

## A condition

`where_sql` takes the condition as text, and the values beside it:

```eciton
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
found = orm.from(Book)
  |> orm.where(Book.year |> orm.less_than(2000))
  |> orm.where_sql("length(title) < ? or title like ?", (10, "%Earth%"))
  |> orm.order_by_sql("lower(title) desc")
  |> orm.all(db)?
io.print(found |> lists.map(b -> b.title))     # => ["Kindred", "A Wizard of Earthsea"]
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

- **`?` is a place for a value**, with both databases. A tuple or a list fills them in their order, and one value alone fills the
  only one. **Never put a value into the text**, or somebody will send you SQL as their name.
- **`??` is a real question mark**, for the operators of `jsonb` in PostgreSQL.
- **`->>` takes a part out of JSON**, for a field with [`@orm.Json`](sum-types.md#asking-for-a-variant): `status ->> 'receipt' = ?`.
- **Names are those of the columns**, and nobody checks them before the program runs. A wrong one is an `Err` from the database.

## Whole statements

`db` is the address of the database, so it also takes statements of your own. The rows go into whatever type you ask for:

```eciton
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
struct Shelf do
  name: String
  books: Int
  latest: Option[Int]
end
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

shelves: List[Shelf] = call Query("""
  select a.name, count(b.id) as books, max(b.year) as latest
  from authors a left join books b on b.author = a.id
  group by a.id order by books desc, a.name
  """) on db?
for shelf in shelves do
  io.print(shelf.name, shelf.books, shelf.latest)
end
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

```output
Octavia Butler 2 Some(2005)
Ursula K. Le Guin 2 Some(1974)
Homer 0 None
```

There are three messages: `Run` returns the number of changed rows, `Query` all rows, and `First` the first one or `None`.
[Statements with SQLite](../sqlite/statements.md) and [with PostgreSQL](../postgres/statements.md) have the details. They differ
in one thing: values are `?` in SQLite, and `$1`, `$2` in PostgreSQL.

## Joins of your own

Columns that are called `0.id` or `1.title` fill the structs of a tuple. The number says which one, and with a `?` behind it that one is an
`Option`:

```eciton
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
rows: List[(Author, Option[Book])] = call Query("""
  select a.id as "0.id", a.name as "0.name", a.born as "0.born",
         b.id as "1?.id", b.title as "1?.title", b.author as "1?.author",
         b.year as "1?.year", b.price as "1?.price", b.in_print as "1?.in_print"
  from authors a left join books b on b.author = a.id and b.year > ?
  order by a.id
  """, 1975) on db?
io.print(rows |> lists.length)     # => 4
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

That works for any number of tables.
