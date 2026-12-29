# Relations and joins

A book has an author, and an author has books. In the database that is a number in one table that is a key in another. The ORM has no
relations that load themselves. You say when to load what, in one of two ways: a join, or a second query for many keys.

## Joins

`join` puts the rows of two queries next to each other, where two fields are equal. A row is then a tuple:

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
authors = orm.from(Author) |> orm.order_by(Author.name)
books = orm.from(Book) |> orm.order_by(Book.year)

pairs = orm.join(authors, books, Author.id, Book.author) |> orm.all(db)?     # List[(Author, Book)]
for (author, book) in pairs do
  io.print("#{author.name}: #{book.title}")
end
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

```output
Octavia Butler: Kindred
Octavia Butler: Fledgling
Ursula K. Le Guin: A Wizard of Earthsea
Ursula K. Le Guin: The Dispossessed
```

Homer is in the table of authors too, but has no books in this shop, so `join` leaves him out. `left_join` keeps every row of the first
query, and the second part becomes an `Option`:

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
authors = orm.from(Author) |> orm.where(Author.name |> orm.like("H%"))
all = orm.left_join(authors, orm.from(Book), Author.id, Book.author) |> orm.all(db)?     # List[(Author, Option[Book])]
for (author, book) in all do
  match book do
    Some(book) -> io.print(author.name, book.title)
    None -> io.print(author.name, "has no books here")
  end
end
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

```output
Homer has no books here
```

- **The joined fields must have the same type.** One of them can be an `Option`.
- **What belongs to one table comes before the join**: conditions, its order, `limit` and `skip`. So a condition on the books of
  a `left_join` still returns every author.
- **`limit` and `skip` after the join** apply to the pairs.
- **The order** is that of the first query, and then that of the next.

## Three tables

The third table is joined to the first one with `join_first`, or to the second one with `join_second`. Both have a variant
with `left_` in front:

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
struct Review do
  id: Int
  book: Int
  stars: Int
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
#| orm.create(db, Review)?
#| orm.insert(db, Review, Review(id: 1, book: 3, stars: 5))?

rows = orm.from(Author)
  |> orm.join(orm.from(Book), Author.id, Book.author)
  |> orm.join_second(orm.from(Review), Book.id, Review.book)
  |> orm.all(db)?
for (author, book, review) in rows do
  io.print(author.name, book.title, review.stars)
end
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

```output
Octavia Butler Kindred 5
```

After a `left_join`, only `join_first` is possible, as the second row may not be there. More than three tables need
[raw SQL](sql.md#joins-of-your-own).

## The N+1 problem

A page with twenty authors and their books is tempting to write as a loop: one query for the authors, and then one for the books of
each. That is 21 queries, and it gets worse with every author. `grouped` takes all keys at once:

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
authors = orm.from(Author) |> orm.order_by(Author.id) |> orm.all(db)?
books = orm.from(Book) |> orm.grouped(Book.author, authors |> lists.map(a -> a.id), db)?
for author in authors do
  io.print(author.name, books |> maps.get(author.id) |> options.unwrap |> lists.length)
end
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

```output
Ursula K. Le Guin 2
Octavia Butler 2
Homer 0
```

It returns a map from each key to its rows. Every key that you ask for is in there, also those without rows.

**Which one to take?** `join` if you want pairs, or conditions on both sides. `grouped` if you want a list in a list, as a page or a JSON
document has it: an author with forty books is then sent once, and not forty times.

## Many to many

A book can have several tags, and a tag many books. That needs a table in between, which is a struct like any other:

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
struct Tag do
  id: Int
  name: String
end

struct BookTag do
  id: Int
  @orm.Index
  book: Int
  @orm.Index
  tag: Int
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
#| orm.create(db, Tag)?
#| orm.create(db, BookTag)?
#| orm.insert(db, Tag, Tag(id: 1, name: "time travel"))?
#| orm.insert(db, BookTag, BookTag(id: 1, book: 3, tag: 1))?

tag = orm.from(Tag) |> orm.where(Tag.name |> orm.equals("time travel"))
found = tag
  |> orm.join(orm.from(BookTag), Tag.id, BookTag.tag)
  |> orm.join_second(orm.from(Book), BookTag.book, Book.id)
  |> orm.all(db)?
for (_, _, book) in found do
  io.print(book.title)
end
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

```output
Kindred
```
