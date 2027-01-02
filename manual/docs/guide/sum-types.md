# Case study: orders with a sum type

A sum type says exactly what a thing can be. A table has rows, and each row has the same columns. This page is about how to bring the
two together: first [the short way](#one-annotation), which is one annotation, and then
[the long way](#when-the-table-should-differ-from-the-type), for a table that should differ from the type.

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

## One annotation

The ORM stores a sum type by the name of its variant, as long as [no variant has fields](models.md#types). These have some, so the field
says that it is stored as JSON:

```eciton
#| import io
#| import orm
#| import results
#| import sqlite
#| type Status =
#|   | Open
#|   | Paid(at: Int, receipt: String)
#|   | Sent(at: Int, receipt: String, parcel: String)
#|   | Cancelled(why: String)
#|
struct Order do
  id: Int
  customer: String
  total: Decimal
  @orm.Json
  status: Status
end

#| fn work() Result[Void, String] do
#| db = sqlite.open(":memory:")?
#| orm.create(db, Order)?
#| orm.insert(db, Order, Order(id: 1, customer: "ada", total: Decimal("12.50"), status: Open))?
order = orm.insert(db, Order, Order(id: 2, customer: "bob", total: Decimal("8"), status: Paid(at: 1_000, receipt: "R7")))?
sent = orm.update(db, order with (status: Sent(at: 1_000, receipt: "R7", parcel: "P1")))?
io.print(sent.status)      # => Sent(1000, "R7", "P1")
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

That is all. `insert`, `update`, `find`, joins and groups take and return the type itself. The column is `jsonb` in PostgreSQL, and in
SQLite text that has to be valid JSON:

| Value | Column |
| --- | --- |
| `Open` | `"Open"` |
| `Paid(at: 1_000, receipt: "R7")` | `{"type": "Paid", "at": 1000, "receipt": "R7"}` |

Every variant has its own JSON, so two of them can have a field of the same name, also with different types. A field can be whatever
[`json`](https://eciton.editiano.com/library/json.html) can write: an Option, a Decimal with all of its digits, a list, another sum type.

### Asking for a variant

`is_variant` takes the name of a variant, whatever its fields are. For a field of a variant there is [SQL](sql.md), which is the same for
both databases:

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
#|   @orm.Json
#|   status: Status
#| end
#|
#| fn work() Result[Void, String] do
#| db = sqlite.open(":memory:")?
#| orm.create(db, Order)?
#| for (id, status) in [(1, Open), (2, Paid(at: 3_000, receipt: "R7")), (3, Paid(at: 2_000, receipt: "R8")), (4, Cancelled(why: "too late"))] do
#|   orm.insert(db, Order, Order(id:, customer: "ada", total: Decimal("12.50"), status:))?
#| end
# What waits to be sent, the oldest first.
waiting = orm.from(Order)
  |> orm.where(Order.status |> orm.is_variant("Paid"))
  |> orm.order_by_sql("cast(status ->> 'at' as bigint)")
  |> orm.all(db)?
io.print(waiting |> lists.map(o -> o.id))      # => [3, 2]

found = orm.from(Order) |> orm.where_sql("status ->> 'receipt' = ?", "R7") |> orm.all(db)?
io.print(found |> lists.map(o -> o.id))        # => [2]
#|
#| wrong = orm.from(Order) |> orm.where(Order.status |> orm.is_variant("Payed")) |> orm.all(db)
io.print(wrong)      # => Err("Status has no variant `Payed`. It has Open, Paid, Sent, Cancelled")
#| call Run("create index orders_paid_at on orders (cast(status ->> 'at' as bigint))") on db?
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

- **The name of a variant is checked when the query runs**, and a wrong one is an `Err`. The names in SQL are checked by nobody, and a
  wrong one finds nothing.
- **`->>` gives text** in PostgreSQL, so a number needs the `cast`.
- **`equals`, `order_by` and the others are an `Err`** for such a field, as the same value can be written in several ways. `is_null`
  works, if the field is an Option.
- **An index** on a field of a variant is a step that you [write yourself](migrations.md#writing-sql-yourself):
  `create index orders_paid_at on orders (cast(status ->> 'at' as bigint))`.

### A row that does not fit

The table may hold what the type does not allow: somebody has repaired a row by hand, or an old program has written it. It does not
turn into a parcel to nowhere three functions later, but into an `Err` with its key, where it is read:

```eciton
#| import io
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
#|   @orm.Json
#|   status: Status
#| end
#|
#| fn work() Result[Void, String] do
#| db = sqlite.open(":memory:")?
#| orm.create(db, Order)?
#| orm.insert(db, Order, Order(id: 7, customer: "eve", total: Decimal("5"), status: Open))?
call Run("""update orders set status = '{"type": "Paid", "at": 1000}' where id = 7""") on db?
io.print(orm.find(db, Order, 7))      # => Err("a row does not fit: orders with id 7: status: `receipt` is missing")
#|   Ok()
#| end
#| fn main(), do: results.unwrap(work())
```

`all` is an `Err` too if one of its rows does not fit, so nothing is left out silently.

### When the type changes

The column stays the same, so [`generate`](migrations.md) has nothing to do. What changes is which rows fit:

| Change | Old rows |
| --- | --- |
| a new variant | fit |
| a new field that is an Option, or has a default | fit |
| any other new field | are an `Err`, until an `update` adds it |
| a variant with a new name | are an `Err`. Write `@json.Name("Paid")` before the variant to keep the old name in the table, or change the rows with an `update` |
| a variant that is gone | are an `Err`. Change them first |

The ORM cannot see these changes, as the table does not know the variants. So write the `update` into
[a migration](migrations.md#writing-sql-yourself) together with the change of the type. For the same reason there is no `check` constraint
for each variant: the ORM only makes sure that the column is JSON.

A field without `@orm.Json` that gets it later needs a decision too, as the names that are there are no JSON yet. `generate` says what
to do.

## When the table should differ from the type

The rest of this page is the long way. First, all three ways next to each other:

| | What the table looks like | Good | Bad |
| --- | --- | --- | --- |
| **One column with JSON** | `status = '{"type":"Paid","at":…}'` | one annotation | the compiler does not check conditions on a field, and there is no foreign key from it |
| **A table for each variant** | `payments`, `parcels`, `cancellations` | no empty columns | every read is a join, and nothing says which one counts |
| **One column for the name, and one for each field** | `stage`, `paid_at`, `receipt`, `parcel`, `why` | easy to query, and to read by people | glue that you write yourself, many columns are NULL, and wrong combinations are possible |

Take the JSON, unless there is a reason against it. Tables of their own are right as soon as there can be several, like an order that is
paid in two parts. Columns are right if

- most queries are about the fields of the variants, and the compiler should check them,
- a field refers to another table, like a parcel in `parcels`,
- other programs or reports read the table, or it is there already.

Say that our shop has such reports. So it is the third one. Its weakness, the wrong combinations, is what the rest of this page is about.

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

On the way back it can, as [a row may not fit](#a-row-that-does-not-fit). So this one returns a `Result`:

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

A row that makes no sense is found here, at the border, and with its number:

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
2. Put `@orm.Json` before the field. For most tables, that is the last step.
3. If the table should differ from the type, write a struct for the row, with the name of the variant and an `Option` for each field.
4. Write `to_row`, which cannot fail, and `from_row`, which can.
5. Keep the rules on the sum type, and read, apply and write in one transaction.
6. Test that everything comes back as it was.

**When is it too much?** If the variants have no fields, not even the annotation is needed: put the type into the struct, and the ORM stores it.
