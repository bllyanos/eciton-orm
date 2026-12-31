# Case study: orders with a sum type

A sum type says exactly what a thing can be. A table has rows, and each row has the same columns. This page is about how to bring the
two together: what was tried, what was rejected, and where the glue goes.

## What it should do

> A customer orders something. The order gets paid, and then it is sent. Until it is sent, it can be cancelled. We want to see every
> order that waits to be sent, the oldest first. And nothing may be sent that is not paid.

The last sentence is the important one.

## First the type, without a thought about tables

What do we know about an order, at each point of its life? A paid one has a receipt. A sent one has a parcel too. A cancelled one has a
reason. A [sum type](https://eciton.editiano.com/guide/variants.html) says that:

```eciton
type Status =
  | Open
  | Paid(at: Int, receipt: String)
  | Sent(at: Int, receipt: String, parcel: String)
  | Cancelled(why: String)

struct Order do
  id: Int
  customer: String
  total: Decimal
  status: Status
end
#| fn main(), do: io.print("ok")
```

There is no paid order without a receipt, as one cannot write it down. All rules of the shop get this type, and none of them has to
check whether the parcel is there.

## Three ways into a table

The ORM stores a sum type by the name of its variant, as long as [no variant has fields](models.md#types). These have some, so an
`insert` of this `Order` with a paid status is an `Err`. That is good, as there is a decision to make:

| | What the table looks like | Good | Bad |
| --- | --- | --- | --- |
| **One column with JSON** | `status = '{"type":"Paid","at":…}'` | two lines of code | the database cannot see into it: no index, no foreign key |
| **A table for each variant** | `payments`, `parcels`, `cancellations` | no empty columns | every read is a join, and nothing says which one counts |
| **One column for the name, and one for each field** | `stage`, `paid_at`, `receipt`, `parcel`, `why` | easy to query, and to read by people | many columns are NULL, and wrong combinations are possible |

What decides it is the question that is asked most: *which orders wait to be sent, the oldest first?* That needs `stage` and `paid_at` as
columns. So it is the third one. Its weakness, the wrong combinations, is what the rest of this page is about.

JSON is right for what is only ever read as a whole, like the settings of a user. Tables of their own are right as soon as there can be
several, like an order that is paid in two parts.

## Two types, and each does one thing well

Now the temptation is to give `Order` these columns, and to be done. Then the type would allow a paid order without a receipt, and every
function would have to check it again. So there is a second struct, only for the table:

```eciton
#| import io
#| import orm
#| type Status =
#|   | Open
#|   | Paid(at: Int, receipt: String)
#|   | Sent(at: Int, receipt: String, parcel: String)
#|   | Cancelled(why: String)
#|
#| struct Order do
#|   id: Int
#|   customer: String
#|   total: Decimal
#|   status: Status
#| end
type Stage = IsOpen | IsPaid | IsSent | IsCancelled

@orm.Table("orders")
struct OrderRow do
  id: Int
  customer: String
  total: Decimal
  @orm.Index
  stage: Stage
  paid_at: Option[Int] = None
  receipt: Option[String] = None
  parcel: Option[String] = None
  why: Option[String] = None
end
#| fn main(), do: io.print("ok")
```

`Order` is what the shop thinks with. `OrderRow` is what the table looks like. `Stage` has the same variants as `Status`, but without the
fields, so the ORM can store it, and conditions on it are checked by the compiler.

It feels like writing everything twice. But the two change for different reasons: a new index is nothing for the shop, and a new
rule is nothing for the table.

## The glue

One function for each direction. Into the table, nothing can go wrong:

```eciton
#| import io
#| import orm
#| type Status =
#|   | Open
#|   | Paid(at: Int, receipt: String)
#|   | Sent(at: Int, receipt: String, parcel: String)
#|   | Cancelled(why: String)
#|
#| struct Order do
#|   id: Int
#|   customer: String
#|   total: Decimal
#|   status: Status
#| end
#|
#| type Stage = IsOpen | IsPaid | IsSent | IsCancelled
#|
#| @orm.Table("orders")
#| struct OrderRow do
#|   id: Int
#|   customer: String
#|   total: Decimal
#|   @orm.Index
#|   stage: Stage
#|   paid_at: Option[Int] = None
#|   receipt: Option[String] = None
#|   parcel: Option[String] = None
#|   why: Option[String] = None
#| end
fn to_row(order: Order) OrderRow do
  row = OrderRow(id: order.id, customer: order.customer, total: order.total, stage: IsOpen)
  match order.status do
    Open -> row
    Paid(at:, receipt:) -> row with (stage: IsPaid, paid_at: Some(at), receipt: Some(receipt))
    Sent(at:, receipt:, parcel:) -> row with (stage: IsSent, paid_at: Some(at), receipt: Some(receipt), parcel: Some(parcel))
    Cancelled(why:) -> row with (stage: IsCancelled, why: Some(why))
  end
end
#| fn main(), do: io.print("ok")
```

On the way back it can. The table may hold what the type does not allow: somebody has repaired a row by hand, or an old program has
written it. So this one returns a `Result`:

```eciton
#| import io
#| import orm
#| import results
#| type Status =
#|   | Open
#|   | Paid(at: Int, receipt: String)
#|   | Sent(at: Int, receipt: String, parcel: String)
#|   | Cancelled(why: String)
#|
#| struct Order do
#|   id: Int
#|   customer: String
#|   total: Decimal
#|   status: Status
#| end
#|
#| type Stage = IsOpen | IsPaid | IsSent | IsCancelled
#|
#| @orm.Table("orders")
#| struct OrderRow do
#|   id: Int
#|   customer: String
#|   total: Decimal
#|   @orm.Index
#|   stage: Stage
#|   paid_at: Option[Int] = None
#|   receipt: Option[String] = None
#|   parcel: Option[String] = None
#|   why: Option[String] = None
#| end
fn from_row(row: OrderRow) Result[Order, String] do
  status = status_of(row) |> results.map_err(why -> "order #{row.id}: #{why}")?
  Ok(Order(id: row.id, customer: row.customer, total: row.total, status:))
end

fn status_of(row: OrderRow) Result[Status, String] do
  match row.stage do
    IsOpen -> Ok(Open)
    IsPaid -> Ok(Paid(at: needed(row.paid_at, "paid_at")?, receipt: needed(row.receipt, "receipt")?))
    IsSent -> Ok(Sent(at: needed(row.paid_at, "paid_at")?, receipt: needed(row.receipt, "receipt")?, parcel: needed(row.parcel, "parcel")?))
    IsCancelled -> Ok(Cancelled(why: needed(row.why, "why")?))
  end
end

fn needed[A](value: Option[A], column: String) Result[A, String]
fn needed(Some(value), _), do: Ok(value)
fn needed(None, column), do: Err("#{column} is missing")
#| fn main(), do: io.print("ok")
```

A row that makes no sense is found here, at the border, and with its number. It does not turn into a parcel to nowhere three functions
later:

```eciton
#| import io
#| import orm
#| import results
#| type Status =
#|   | Open
#|   | Paid(at: Int, receipt: String)
#|   | Sent(at: Int, receipt: String, parcel: String)
#|   | Cancelled(why: String)
#|
#| struct Order do
#|   id: Int
#|   customer: String
#|   total: Decimal
#|   status: Status
#| end
#|
#| type Stage = IsOpen | IsPaid | IsSent | IsCancelled
#|
#| @orm.Table("orders")
#| struct OrderRow do
#|   id: Int
#|   customer: String
#|   total: Decimal
#|   @orm.Index
#|   stage: Stage
#|   paid_at: Option[Int] = None
#|   receipt: Option[String] = None
#|   parcel: Option[String] = None
#|   why: Option[String] = None
#| end
#|
#| fn from_row(row: OrderRow) Result[Order, String] do
#|   status = status_of(row) |> results.map_err(why -> "order #{row.id}: #{why}")?
#|   Ok(Order(id: row.id, customer: row.customer, total: row.total, status:))
#| end
#|
#| fn status_of(row: OrderRow) Result[Status, String] do
#|   match row.stage do
#|     IsOpen -> Ok(Open)
#|     IsPaid -> Ok(Paid(at: needed(row.paid_at, "paid_at")?, receipt: needed(row.receipt, "receipt")?))
#|     IsSent -> Ok(Sent(at: needed(row.paid_at, "paid_at")?, receipt: needed(row.receipt, "receipt")?, parcel: needed(row.parcel, "parcel")?))
#|     IsCancelled -> Ok(Cancelled(why: needed(row.why, "why")?))
#|   end
#| end
#|
#| fn needed[A](value: Option[A], column: String) Result[A, String]
#| fn needed(Some(value), _), do: Ok(value)
#| fn needed(None, column), do: Err("#{column} is missing")
broken = OrderRow(id: 7, customer: "eve", total: Decimal("5"), stage: IsPaid, paid_at: Some(1_000))
io.print(from_row(broken))      # => Err("order 7: receipt is missing")
```

This is the whole trick: **check once, when it comes in, and put the result into a type that cannot be wrong.** For JSON from a browser it
is the same.

## The rules know nothing about tables

*Nothing may be sent that is not paid.* As a function from an order to an order:

```eciton
#| type Status =
#|   | Open
#|   | Paid(at: Int, receipt: String)
#|   | Sent(at: Int, receipt: String, parcel: String)
#|   | Cancelled(why: String)
#|
#| struct Order do
#|   id: Int
#|   customer: String
#|   total: Decimal
#|   status: Status
#| end
fn send(order: Order, parcel: String) Result[Order, String] do
  match order.status do
    Paid(at:, receipt:) -> Ok(order with (status: Sent(at:, receipt:, parcel:)))
    Open -> Err("it is not paid yet")
    Sent(parcel: old, ..) -> Err("it is on its way already, as #{old}")
    Cancelled(why:) -> Err("it was cancelled: #{why}")
  end
end
#| fn main(), do: io.print("ok")
```

There is no database in it, so a test of it needs none. And there is no `_ ->`, so the compiler asks here too when there is a new status.

## Putting it together

What is left is to read, to apply a rule, and to write. That is the same for all rules, so it is one function that takes the rule:

```eciton
#| import io
#| import lists
#| import orm
#| import results
#| import sqlite
#| type Status =
#|   | Open
#|   | Paid(at: Int, receipt: String)
#|   | Sent(at: Int, receipt: String, parcel: String)
#|   | Cancelled(why: String)
#|
#| struct Order do
#|   id: Int
#|   customer: String
#|   total: Decimal
#|   status: Status
#| end
#|
#| type Stage = IsOpen | IsPaid | IsSent | IsCancelled
#|
#| @orm.Table("orders")
#| struct OrderRow do
#|   id: Int
#|   customer: String
#|   total: Decimal
#|   @orm.Index
#|   stage: Stage
#|   paid_at: Option[Int] = None
#|   receipt: Option[String] = None
#|   parcel: Option[String] = None
#|   why: Option[String] = None
#| end
#|
#| fn to_row(order: Order) OrderRow do
#|   row = OrderRow(id: order.id, customer: order.customer, total: order.total, stage: IsOpen)
#|   match order.status do
#|     Open -> row
#|     Paid(at:, receipt:) -> row with (stage: IsPaid, paid_at: Some(at), receipt: Some(receipt))
#|     Sent(at:, receipt:, parcel:) -> row with (stage: IsSent, paid_at: Some(at), receipt: Some(receipt), parcel: Some(parcel))
#|     Cancelled(why:) -> row with (stage: IsCancelled, why: Some(why))
#|   end
#| end
#|
#| fn from_row(row: OrderRow) Result[Order, String] do
#|   status = status_of(row) |> results.map_err(why -> "order #{row.id}: #{why}")?
#|   Ok(Order(id: row.id, customer: row.customer, total: row.total, status:))
#| end
#|
#| fn status_of(row: OrderRow) Result[Status, String] do
#|   match row.stage do
#|     IsOpen -> Ok(Open)
#|     IsPaid -> Ok(Paid(at: needed(row.paid_at, "paid_at")?, receipt: needed(row.receipt, "receipt")?))
#|     IsSent -> Ok(Sent(at: needed(row.paid_at, "paid_at")?, receipt: needed(row.receipt, "receipt")?, parcel: needed(row.parcel, "parcel")?))
#|     IsCancelled -> Ok(Cancelled(why: needed(row.why, "why")?))
#|   end
#| end
#|
#| fn needed[A](value: Option[A], column: String) Result[A, String]
#| fn needed(Some(value), _), do: Ok(value)
#| fn needed(None, column), do: Err("#{column} is missing")
fn change(db: Address[Database], id: Int, rule: fn(Order) Result[Order, String]) Result[Order, String] do
  sqlite.transaction(db, tx -> do
    match orm.find(tx, OrderRow, id)? do
      Some(row) -> orm.update(tx, to_row(rule(from_row(row)?)?)) |> results.then(from_row)
      None -> Err("there is no order #{id}")
    end
  end)
end

fn to_send(db: Address[Database]) Result[List[Order], String] do
  rows = orm.from(OrderRow) |> orm.where(OrderRow.stage |> orm.equals(IsPaid)) |> orm.order_by(OrderRow.paid_at) |> orm.all(db)?
  results.all(lists.map(rows, from_row))
end
#| fn main(), do: io.print("ok")
```

The transaction is not decoration. Without it, two people could click on *send* at the same time: both read a paid order, both
rules say yes, and there are two parcels. With SQLite, the second one waits, reads an order that was sent, and gets an `Err`.

In PostgreSQL, two transactions can read the same row at the same time, so there the row has to be locked first, with
[`for update`](../postgres/transactions.md).

And from outside it looks like this:

```eciton
#| import io
#| import lists
#| import orm
#| import results
#| import sqlite
#| type Status =
#|   | Open
#|   | Paid(at: Int, receipt: String)
#|   | Sent(at: Int, receipt: String, parcel: String)
#|   | Cancelled(why: String)
#|
#| struct Order do
#|   id: Int
#|   customer: String
#|   total: Decimal
#|   status: Status
#| end
#|
#| type Stage = IsOpen | IsPaid | IsSent | IsCancelled
#|
#| @orm.Table("orders")
#| struct OrderRow do
#|   id: Int
#|   customer: String
#|   total: Decimal
#|   @orm.Index
#|   stage: Stage
#|   paid_at: Option[Int] = None
#|   receipt: Option[String] = None
#|   parcel: Option[String] = None
#|   why: Option[String] = None
#| end
#|
#| fn to_row(order: Order) OrderRow do
#|   row = OrderRow(id: order.id, customer: order.customer, total: order.total, stage: IsOpen)
#|   match order.status do
#|     Open -> row
#|     Paid(at:, receipt:) -> row with (stage: IsPaid, paid_at: Some(at), receipt: Some(receipt))
#|     Sent(at:, receipt:, parcel:) -> row with (stage: IsSent, paid_at: Some(at), receipt: Some(receipt), parcel: Some(parcel))
#|     Cancelled(why:) -> row with (stage: IsCancelled, why: Some(why))
#|   end
#| end
#|
#| fn from_row(row: OrderRow) Result[Order, String] do
#|   status = status_of(row) |> results.map_err(why -> "order #{row.id}: #{why}")?
#|   Ok(Order(id: row.id, customer: row.customer, total: row.total, status:))
#| end
#|
#| fn status_of(row: OrderRow) Result[Status, String] do
#|   match row.stage do
#|     IsOpen -> Ok(Open)
#|     IsPaid -> Ok(Paid(at: needed(row.paid_at, "paid_at")?, receipt: needed(row.receipt, "receipt")?))
#|     IsSent -> Ok(Sent(at: needed(row.paid_at, "paid_at")?, receipt: needed(row.receipt, "receipt")?, parcel: needed(row.parcel, "parcel")?))
#|     IsCancelled -> Ok(Cancelled(why: needed(row.why, "why")?))
#|   end
#| end
#|
#| fn needed[A](value: Option[A], column: String) Result[A, String]
#| fn needed(Some(value), _), do: Ok(value)
#| fn needed(None, column), do: Err("#{column} is missing")
#|
#| fn send(order: Order, parcel: String) Result[Order, String] do
#|   match order.status do
#|     Paid(at:, receipt:) -> Ok(order with (status: Sent(at:, receipt:, parcel:)))
#|     Open -> Err("it is not paid yet")
#|     Sent(parcel: old, ..) -> Err("it is on its way already, as #{old}")
#|     Cancelled(why:) -> Err("it was cancelled: #{why}")
#|   end
#| end
#|
#| fn change(db: Address[Database], id: Int, rule: fn(Order) Result[Order, String]) Result[Order, String] do
#|   sqlite.transaction(db, tx -> do
#|     match orm.find(tx, OrderRow, id)? do
#|       Some(row) -> orm.update(tx, to_row(rule(from_row(row)?)?)) |> results.then(from_row)
#|       None -> Err("there is no order #{id}")
#|     end
#|   end)
#| end
#|
#| fn to_send(db: Address[Database]) Result[List[Order], String] do
#|   rows = orm.from(OrderRow) |> orm.where(OrderRow.stage |> orm.equals(IsPaid)) |> orm.order_by(OrderRow.paid_at) |> orm.all(db)?
#|   results.all(lists.map(rows, from_row))
#| end
#|
#| fn work() Result[Void, String] do
#| db = sqlite.open(":memory:")?
#| orm.create(db, OrderRow)?
#| ada = Order(id: 1, customer: "ada", total: Decimal("12.50"), status: Open)
#| bob = Order(id: 2, customer: "bob", total: Decimal("8"), status: Paid(at: 1_000, receipt: "R7"))
#| for order in [ada, bob] do
#|   orm.insert(db, OrderRow, to_row(order))?
#| end
io.print(change(db, 2, order -> send(order, "P1")) |> results.map(order -> order.status))
# => Ok(Sent(1000, "R7", "P1"))
io.print(change(db, 1, order -> send(order, "P2")) |> results.map(order -> order.status))
# => Err("it is not paid yet")
io.print(to_send(db)? |> lists.length)      # => 0
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

```text
web page ── Order ── send, cancel ── Order ──┬── to_row ───▶ OrderRow ── table "orders"
                                             └◀─ from_row ── OrderRow ──┘
```

Everything to the left of the glue can rely on the type. Everything to the right is plain columns.

## One more variant

Half a year later, money can be given back. Add `Refunded(at: Int, amount: Decimal)` to `Status`, and do nothing else. The compiler then
lists the work:

- `to_row` does not cover `Refunded`, so `Stage` needs `IsRefunded`, and the table two columns,
- then `status_of` does not cover `IsRefunded`,
- `send` does not cover `Refunded`: may one send it? *That* is a question for the shop, and it is asked before a customer does.

New columns are an `Option`, so [the migration](migrations.md) is a file that you generate, and all old rows stay valid.

What the compiler cannot see is the data. `stage` holds the *names* of the variants, so a new name for `IsPaid` needs an `update` of all rows
in the same migration.

## If others write into the table too

Then the database can guard the same rules, with a `check` for each variant. The ORM does not generate those, so write that step
[by hand](migrations.md#writing-sql-yourself):

```eciton
STEPS = [
  """
  create table orders (
    id integer primary key,
    customer text not null,
    total text not null,
    stage text not null,
    paid_at integer,
    receipt text,
    parcel text,
    why text,
    check (stage not in ('IsPaid', 'IsSent') or (paid_at is not null and receipt is not null)),
    check (stage <> 'IsSent' or parcel is not null),
    check (stage <> 'IsCancelled' or why is not null)
  )
  """,
]
#| fn work() Result[Void, String] do
#| db = sqlite.open(":memory:")?
#| orm.migrate(db, STEPS)?
#| wrong = call Run("insert into orders (customer, total, stage) values ('eve', '5', 'IsPaid')") on db
#| if results.is_ok(wrong) do panic("the check does not work") end
#| call Run("insert into orders (customer, total, stage) values ('eve', '5', 'IsOpen')") on db?
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

A wrong row is now refused when it is written, by whomever. As long as only your program writes, `from_row` is enough.

## The one test that you need

Glue is boring, and that is where one mixes up two columns. This test finds it, as every status has to come back as it was:

```eciton
#| import assert
#| import lists
#| import orm
#| import results
#| import sqlite
#| type Status =
#|   | Open
#|   | Paid(at: Int, receipt: String)
#|   | Sent(at: Int, receipt: String, parcel: String)
#|   | Cancelled(why: String)
#|
#| struct Order do
#|   id: Int
#|   customer: String
#|   total: Decimal
#|   status: Status
#| end
#|
#| type Stage = IsOpen | IsPaid | IsSent | IsCancelled
#|
#| @orm.Table("orders")
#| struct OrderRow do
#|   id: Int
#|   customer: String
#|   total: Decimal
#|   @orm.Index
#|   stage: Stage
#|   paid_at: Option[Int] = None
#|   receipt: Option[String] = None
#|   parcel: Option[String] = None
#|   why: Option[String] = None
#| end
#|
#| fn to_row(order: Order) OrderRow do
#|   row = OrderRow(id: order.id, customer: order.customer, total: order.total, stage: IsOpen)
#|   match order.status do
#|     Open -> row
#|     Paid(at:, receipt:) -> row with (stage: IsPaid, paid_at: Some(at), receipt: Some(receipt))
#|     Sent(at:, receipt:, parcel:) -> row with (stage: IsSent, paid_at: Some(at), receipt: Some(receipt), parcel: Some(parcel))
#|     Cancelled(why:) -> row with (stage: IsCancelled, why: Some(why))
#|   end
#| end
#|
#| fn from_row(row: OrderRow) Result[Order, String] do
#|   status = status_of(row) |> results.map_err(why -> "order #{row.id}: #{why}")?
#|   Ok(Order(id: row.id, customer: row.customer, total: row.total, status:))
#| end
#|
#| fn status_of(row: OrderRow) Result[Status, String] do
#|   match row.stage do
#|     IsOpen -> Ok(Open)
#|     IsPaid -> Ok(Paid(at: needed(row.paid_at, "paid_at")?, receipt: needed(row.receipt, "receipt")?))
#|     IsSent -> Ok(Sent(at: needed(row.paid_at, "paid_at")?, receipt: needed(row.receipt, "receipt")?, parcel: needed(row.parcel, "parcel")?))
#|     IsCancelled -> Ok(Cancelled(why: needed(row.why, "why")?))
#|   end
#| end
#|
#| fn needed[A](value: Option[A], column: String) Result[A, String]
#| fn needed(Some(value), _), do: Ok(value)
#| fn needed(None, column), do: Err("#{column} is missing")
test "every status comes back as it was" do
  db = sqlite.open(":memory:") |> results.unwrap
  orm.create(db, OrderRow) |> results.unwrap
  every = [Open, Paid(at: 1, receipt: "R1"), Sent(at: 1, receipt: "R1", parcel: "P1"), Cancelled(why: "too late")]
  for (status, id) in lists.zip(every, [1, 2, 3, 4]) do
    order = Order(id:, customer: "ada", total: Decimal("12.50"), status:)
    stored = orm.insert(db, OrderRow, to_row(order)) |> results.unwrap
    assert.equal(from_row(stored), Ok(order))
  end
end
```

A new variant belongs into that list. The compiler does not remind you of this one.

## The steps, for your own type

1. Write the sum type first, as if there were no database.
2. Which questions will the table be asked? What they need becomes columns. The rest may be JSON.
3. Write a struct for the row, with the name of the variant and an `Option` for each field.
4. Write `to_row`, which cannot fail, and `from_row`, which can.
5. Keep the rules on the sum type, and read, apply and write in one transaction.
6. Test that everything comes back as it was.

**When is it too much?** If the variants have no fields, all of this is one line: put the type into the struct, and the ORM stores it.
