import { v } from "convex/values"
import { mutation, query } from "./_generated/server"
import type { MutationCtx } from "./_generated/server"

const maxStayDays = 366

export const list = query({
  args: {
    endDate: v.string(),
    startDate: v.string(),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity()
    if (identity === null) {
      return []
    }

    return await ctx.db
      .query("stays")
      .withIndex("by_date", (q) => q.gte("date", args.startDate).lte("date", args.endDate))
      .collect()
  },
})

export const saveRange = mutation({
  args: {
    endDate: v.string(),
    guestName: v.string(),
    notes: v.string(),
    startDate: v.string(),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity()
    if (identity === null) {
      throw new Error("Not authenticated")
    }

    const existing = await ctx.db
      .query("stays")
      .withIndex("by_date", (q) => q.gte("date", args.startDate).lte("date", args.endDate))
      .collect()

    const guestName = args.guestName.trim()
    const notes = args.notes.trim()
    if (guestName === "") {
      for (const stay of existing) {
        await ctx.db.delete(stay._id)
      }
      return
    }

    for (const stay of existing) {
      if (stay.guestName === guestName) {
        await ctx.db.delete(stay._id)
      }
    }

    for (const date of datesBetween(args.startDate, args.endDate)) {
      await ctx.db.insert("stays", { date, guestName, notes })
    }
  },
})

export const removeStay = mutation({
  args: {
    date: v.string(),
    guestName: v.string(),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity()
    if (identity === null) {
      throw new Error("Not authenticated")
    }

    const guestName = args.guestName.trim()
    if (guestName === "") {
      return
    }

    const stayExists = await hasGuestStayOnDate(ctx, guestName, args.date)
    if (!stayExists) {
      return
    }

    const startDate = await findStayBoundary(ctx, guestName, args.date, -1)
    const endDate = await findStayBoundary(ctx, guestName, args.date, 1)

    for (const date of datesBetween(startDate, endDate)) {
      const stays = ctx.db
        .query("stays")
        .withIndex("by_guestName_and_date", (q) => q.eq("guestName", guestName).eq("date", date))

      for await (const stay of stays) {
        await ctx.db.delete(stay._id)
      }
    }
  },
})

async function findStayBoundary(
  ctx: MutationCtx,
  guestName: string,
  date: string,
  direction: -1 | 1,
) {
  let boundary = date

  for (let checkedDays = 0; checkedDays < maxStayDays; checkedDays += 1) {
    const nextDate = addDays(boundary, direction)
    const hasStay = await hasGuestStayOnDate(ctx, guestName, nextDate)
    if (!hasStay) {
      return boundary
    }
    boundary = nextDate
  }

  return boundary
}

async function hasGuestStayOnDate(ctx: MutationCtx, guestName: string, date: string) {
  const stays = await ctx.db
    .query("stays")
    .withIndex("by_guestName_and_date", (q) => q.eq("guestName", guestName).eq("date", date))
    .take(1)

  return stays.length > 0
}

function datesBetween(startDate: string, endDate: string) {
  const dates: string[] = []
  const cursor = parseDate(startDate)
  const end = parseDate(endDate)

  while (cursor.getTime() <= end.getTime()) {
    dates.push(formatDate(cursor))
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }

  return dates
}

function parseDate(date: string) {
  return new Date(`${date}T00:00:00.000Z`)
}

function formatDate(date: Date) {
  return date.toISOString().slice(0, 10)
}

function addDays(date: string, days: number) {
  const nextDate = parseDate(date)
  nextDate.setUTCDate(nextDate.getUTCDate() + days)
  return formatDate(nextDate)
}
