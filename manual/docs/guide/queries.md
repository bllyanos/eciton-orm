# Queries

A query is a value. `orm.from(Book)` asks for all books, every step after it makes a new query that asks for less, and nothing is sent
until you execute it. These are the books of the examples:

| title | author | year | price |
| --- | --- | --- | --- |
| A Wizard of Earthsea | Ursula K. Le Guin | 1968 | 12.00 |
| The Dispossessed | Ursula K. Le Guin | 1974 | 14.50 |
| Kindred | Octavia Butler | 1979 | 11.00 |
| Fledgling | Octavia Butler | 2005 | 16.00 |

## Conditions

`where` takes a condition, and a condition begins with a field:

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
old = orm.from(Book) |> orm.where(Book.year |> orm.less_than(1975)) |> orm.all(db)?
io.print(old |> lists.map(b -> b.title))     # => ["A Wizard of Earthsea", "The Dispossessed"]
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

| | |
| --- | --- |
| `orm.equals(1979)`, `orm.not_equals(1979)` | `not_equals` also matches NULL |
| `orm.more_than`, `orm.at_least`, `orm.less_than`, `orm.at_most` | |
| `orm.between(1970, 1979)` | includes both ends |
| `orm.one_of([1, 2])` | an empty list matches nothing |
| `orm.like("The %")` | `%` is any text, and `_` any single character |
| `orm.is_null(Author.born)`, `orm.is_not_null(Author.born)` | these take the field directly |

An `Option` field takes plain values: `Author.born |> orm.at_least(1900)`. Rows with NULL do not match, as nobody knows whether they
would.

> `like` ignores the case of ASCII letters in SQLite, and respects it in PostgreSQL. If that matters, write
> `orm.where_sql("lower(title) like ?", "the %")` for both.

## And, or, not

Several `where` are combined with *and*. For everything else there are three functions that take a list:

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
  |> orm.where(orm.any_of([Book.year |> orm.more_than(2000), Book.title |> orm.like("The %")]))
  |> orm.where(Book.price |> orm.less_than(Decimal("15")))
  |> orm.all(db)?
io.print(found |> lists.map(b -> b.title))     # => ["The Dispossessed"]
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

`any_of` is *or*, `all_of` is *and*, and `none_of` matches rows for which no condition is true. They can stand inside of each other.

## Order and pages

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
newest = orm.from(Book) |> orm.order_by_desc(Book.year) |> orm.order_by(Book.title)
io.print(newest |> orm.limit(2) |> orm.all(db)? |> lists.map(b -> b.year))                   # => [2005, 1979]
io.print(newest |> orm.skip(2) |> orm.limit(2) |> orm.all(db)? |> lists.map(b -> b.year))    # => [1974, 1968]
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

- **A second `order_by`** decides where the first one leaves a tie.
- **Without an order**, the database returns rows as it likes. So a page needs one, and it should be unique: end it with the key.
- **`skip` gets slower** the further it goes, as the database reads all that it skips. For long lists, remember the last
  key and ask for what follows it: `orm.where(Book.id |> orm.more_than(last))`.
- **NULL comes first in SQLite**, and last in PostgreSQL.

## Executing

| | returns |
| --- | --- |
| `orm.all(db)` | all rows, as a list |
| `orm.first(db)` | the first row, or `None` |
| `orm.count(db)` | how many there are |
| `orm.delete_all(db)` | deletes them, and returns how many there were |
| `orm.grouped(field, keys, db)` | the rows [for each of many keys](relations.md#the-n-1-problem) |

`all` holds every row in memory. For very many, use pages, or [`pg.fold_rows`](../postgres/bulk.md) with PostgreSQL.

## Counting and deleting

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
seventies = orm.from(Book) |> orm.where(Book.year |> orm.between(1970, 1979))
io.print(seventies |> orm.count(db)?)           # => 2
io.print(seventies |> orm.delete_all(db)?)      # => 2
io.print(orm.from(Book) |> orm.count(db)?)      # => 2
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

`orm.from(Book) |> orm.delete_all(db)` without a condition empties the table. A query with a `limit` cannot delete, and returns an
`Err`.

## Building queries

As a query is a value, a function can take one and return another. That is how a search with optional filters stays readable:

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
fn search(text: Option[String], before: Option[Int]) Select[Book] do
  query = orm.from(Book) |> orm.order_by(Book.title)
  query = match text do
    Some(text) -> query |> orm.where(Book.title |> orm.like("%#{text}%"))
    None -> query
  end
  match before do
    Some(year) -> query |> orm.where(Book.year |> orm.less_than(year))
    None -> query
  end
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

io.print(search(Some("ed"), Some(2000)) |> orm.all(db)? |> lists.map(b -> b.title))     # => ["Kindred", "The Dispossessed"]
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

To see what will be sent, there is `orm.sql(query)`:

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
#| fn main() do
io.print(orm.from(Author) |> orm.where(Author.born |> orm.at_least(1900)) |> orm.sql)
#| end
```

```output
select "id", "name", "born" from "authors" where ("born" >= :v1)
```

The value is not in there. It travels beside the SQL, and never as a part of it, so no input can change what a statement does.
