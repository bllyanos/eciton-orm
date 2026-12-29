<section class="sky"><canvas id="ants" aria-hidden="true"></canvas><div class="wide">

# Your structs are the tables

An ORM for [Tetramorium](https://terium.editiano.com), with SQLite and PostgreSQL. The compiler checks your queries, and SQL is never far away.

<p class="next"><a href="guide/start.html">Get started</a> <a href="guide/index.html">Read the guide</a> <a href="https://github.com/bllyanos/tetramorium-orm">GitHub</a></p>

<p class="count">Experimental, like Tetramorium itself: the API can change with every version.</p>
</div></section>

<section><div class="wide">

## A struct, a table, a query

There is nothing to generate and nothing to configure. A struct says what a row looks like, and its fields build the conditions.

```terium
struct User do
  id: Int
  name: String
  age: Option[Int]
end

#| struct NewUser do
#|   name: String
#|   age: Option[Int]
#| end
#| fn main() do
#|   io.print(work() |> results.unwrap)
#| end
#| fn work() Result[List[String], String] do
#| db = sqlite.open(":memory:")?
#| orm.create(db, User)?
#| for (name, age) in [("Ada", Some(36)), ("Bob", Some(17)), ("Eve", Some(52)), ("Joe", None)] do
#|   orm.insert(db, User, NewUser(name:, age:))?
#| end
adults = orm.from(User)
  |> orm.where(User.age |> orm.at_least(18))
  |> orm.order_by(User.name)
  |> orm.all(db)?
#| Ok(lists.map(adults, u -> u.name))
#| end
```

```output
["Ada", "Eve"]
```

[Queries](guide/queries.md)

</div></section>

<section><div class="wide">

## Mistakes are found before the program runs

A wrong name, a value of the wrong type or a field of another table does not compile.

```terium
#| import orm
#| struct User do
#|   id: Int
#|   age: Option[Int]
#| end
#| struct Post do
#|   id: Int
#| end
#| fn main() do
users = orm.from(User)
users |> orm.where(User.age |> orm.at_least("18"))  # error: expects Int, got String
users |> orm.where(User.agee |> orm.at_least(18))   # error: User has no field `agee`
users |> orm.where(Post.id |> orm.equals(1))        # error: got Condition[Post]
#| end
```

[Models](guide/models.md)

</div></section>

<section><div class="wide">

## SQLite today, PostgreSQL tomorrow

Every function takes the address of a database. Which one that is, stands in a single line.

```terium
db = sqlite.open("shop.db")?
```

```terium
#| import pg
#| fn two() Result[Address[Pool], String] do
db = pg.connect("postgres://app:secret@localhost/shop")?
#|   Ok(db)
#| end
#| fn main(), do: io.print(results.is_ok(two()))
```

[Which database?](guide/databases.md)

</div></section>

<section><div class="wide">

## Schema changes are SQL that you can read

`plan` compares the tables with your structs, and shows what is missing. It changes nothing. You review the SQL, and
add it as the next step.

```sql
alter table "users" add column "points" bigint not null default 7;
create index "users_age_index" on "users" ("age");
```

[Schema changes](guide/migrations.md)

</div></section>
