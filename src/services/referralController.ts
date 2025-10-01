import { pullNativePrices } from "../utils/nativePrice";
import { generateAmountCalculationCases } from "../utils/amountCalculationCases";
import { TypedRequestQuery } from "../types";
import { Prisma } from "@prisma/client";
import { prisma } from "../configs/prisma";
import type { Response } from "express";
import { replaceBigIntToString } from "../utils/hooks";

type GetAllReferrersRequest = {
  page: string;
  limit: string;
  searchByName?: string;
  searchByReferral?: string;
  searchByUsername?: string;
  searchByFullName?: string;
  groupName?: string;
  alpha_user?: string;
  orderBy?: "count" | "7_days_volume" | "total_volume";
  orderDir?: "DESC" | "ASC" | "asc" | "desc";
};

type Referrer = {
  referrer_user_id?: string;
  referrer_user_name: string;
  referrer_user_full_name: string;
  referral_count: number;
  weekly_volume: number;
  total_volume: number;
  rev_share_percent_user_invite: number;
  total_earning: number;
  referred_by: string;
  handle: string;
  weekly_trade_count: number | null;
};

export const getReferrersByParams = async (
  req: TypedRequestQuery<GetAllReferrersRequest>,
  res: Response
) => {
  try {
    const chainPrices = await pullNativePrices();
    const chainCases = generateAmountCalculationCases(chainPrices);
    const chainCasesWithFee = generateAmountCalculationCases(
      chainPrices,
      true,
      "R.rev_share_percentage"
    );

    const {
      page,
      limit,
      orderBy,
      orderDir = "ASC",
      searchByName,
      searchByReferral,
      searchByUsername,
      searchByFullName,
    } = req.query;

    const pageIndex = Number(page) || 0;
    const limitIndex = Number(limit) || 5;
    const startIndex = pageIndex * limitIndex;
    const order =
      orderBy === undefined
        ? Prisma.sql`TotalEarningData.total_earning_amount`
        : orderBy === "count"
        ? Prisma.sql`Rrefs.count`
        : orderBy === "7_days_volume"
        ? Prisma.sql`RevWeeklyData.rev_weekly_amount`
        : Prisma.sql`RevTotalData.rev_total_amount`;
    const orderDirection =
      orderDir.toUpperCase() === "ASC" ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    const nullDir =
      orderDir.toUpperCase() === "ASC"
        ? Prisma.sql`NULLS FIRST`
        : Prisma.sql`NULLS LAST`;

    const search: Prisma.Sql[] = [];
    if (searchByReferral && String(searchByReferral).trim()) {
      search.push(
        Prisma.sql`U.id::text ILIKE ${"%" + searchByReferral.trim() + "%"}`
      );
    }
    if (searchByName && String(searchByName).trim()) {
      const trim = "%" + searchByName.trim() + "%";
      search.push(
        Prisma.sql`(U.username ILIKE ${trim} OR U.full_name ILIKE ${trim})`
      );
    }
    const or =
      search.length > 0
        ? Prisma.sql`(${Prisma.join(search, " OR ")})`
        : Prisma.sql``;
    const andParts: Prisma.Sql[] = [];
    if (searchByUsername && String(searchByUsername).trim()) {
      andParts.push(
        Prisma.sql`U.username ILIKE ${"%" + searchByUsername.trim() + "%"}`
      );
    }
    if (searchByFullName && String(searchByFullName).trim()) {
      andParts.push(
        Prisma.sql`U.full_name ILIKE ${"%" + searchByFullName.trim() + "%"}`
      );
    }
    const and =
      andParts.length > 0
        ? Prisma.sql`${Prisma.join(andParts, " AND ")}`
        : Prisma.sql``;
    let where = Prisma.sql``;
    if (search.length > 0 && andParts.length > 0) {
      where = Prisma.sql`WHERE ${or} AND ${and}`;
    } else if (search.length > 0) {
      where = Prisma.sql`WHERE ${or}`;
    } else if (andParts.length > 0) {
      where = Prisma.sql`WHERE ${and}`;
    }

    const referrers: Referrer[] = await prisma.$queryRaw<Referrer[]>(
      Prisma.sql`
      SELECT
        U.id  AS referred_by,
        U.username  AS referrer_user_name,
        U.full_name  AS referrer_user_full_name,
        U.referral_id AS handle,
        Rrefs.count AS referral_count,
        RevWeeklyData.rev_weekly_amount AS weekly_volume,
        RevTotalData.rev_total_amount AS total_volume,
        WeeklyTradeCount.weekly_trade_count AS weekly_trade_count,
        U.rev_share_percent_user_invite AS rev_share_percent_user_invite,
        TotalEarningData.total_earning_amount AS total_earning
      FROM (
        SELECT referred_by, COUNT(id) AS count
        FROM "public"."User" WHERE referred_by != 0
        GROUP BY referred_by
      ) Rrefs
      LEFT JOIN public."User" U
        ON U.id = Rrefs.referred_by
      LEFT JOIN (
        SELECT
          R.user_id as user_id,
          COUNT(*) as trade_count,
          SUM(CASE ${Prisma.raw(chainCases)} ELSE 0 END) as rev_total_amount
        FROM Public."Trade" T
        LEFT JOIN public."RevShare" R ON T.id = R.trade_id
        WHERE T.fee_amount <> '' AND R.rev_share_type <> 'user_invite_second_level'
        GROUP BY R.user_id
      ) AS RevTotalData
        ON U.id = RevTotalData.user_id
      LEFT JOIN (
        SELECT
          R.user_id as user_id,
          SUM(CASE ${Prisma.raw(chainCases)} ELSE 0 END) as rev_weekly_amount
        FROM Public."Trade" T
        LEFT JOIN public."RevShare" R ON T.id = R.trade_id
        WHERE T.fee_amount <> '' AND R.rev_share_type <> 'user_invite_second_level'
          AND T.created_at BETWEEN NOW() - INTERVAL '1 week' AND NOW()
        GROUP BY R.user_id
      ) AS RevWeeklyData
        ON U.id = RevWeeklyData.user_id
      LEFT JOIN (
        SELECT
          R.user_id as user_id,
          COUNT(DISTINCT T.id) as weekly_trade_count
        FROM Public."Trade" T
        LEFT JOIN public."RevShare" R ON T.id = R.trade_id
        WHERE T.fee_amount <> '' AND R.rev_share_type <> 'user_invite_second_level'
          AND T.created_at BETWEEN NOW() - INTERVAL '3 week' AND NOW()
        GROUP BY R.user_id
      ) AS WeeklyTradeCount
        ON U.id = WeeklyTradeCount.user_id
      LEFT JOIN (
        SELECT
          R.user_id as user_id,
          SUM(CASE ${Prisma.raw(
            chainCasesWithFee
          )} ELSE 0 END) as total_earning_amount
        FROM Public."Trade" T
        LEFT JOIN public."RevShare" R ON T.id = R.trade_id
        WHERE T.fee_amount <> '' AND R.rev_share_type <> 'user_invite_second_level'
        GROUP BY R.user_id
      ) AS TotalEarningData
        ON U.id = TotalEarningData.user_id
      ${where}
      GROUP BY
        U.id,
        U.username,
        U.full_name,
        U.referral_id,
        Rrefs.count,
        RevWeeklyData.rev_weekly_amount,
        RevTotalData.rev_total_amount,
        WeeklyTradeCount.weekly_trade_count,
        U.rev_share_percent_user_invite,
        TotalEarningData.total_earning_amount
      ORDER BY ${order} ${orderDirection} ${nullDir}
      LIMIT ${limitIndex} OFFSET ${startIndex};
    `
    );
    const totalCountResult = await prisma.$queryRaw<{ count: number }[]>(
      Prisma.sql`
      SELECT COUNT(*)::int AS count
      FROM (
        SELECT U.id
        FROM (
          SELECT referred_by, COUNT(id) AS count
        FROM "public"."User" WHERE referred_by != 0
        GROUP BY referred_by
        ) Rrefs
        LEFT JOIN public."User" U ON U.id = Rrefs.referred_by
        ${where}
      ) AS filtered_ids;
    `
    );

    const totalCount = Number(totalCountResult[0]?.count ?? 0);

    const referrersStringified = JSON.stringify(
      referrers,
      replaceBigIntToString
    );

    return res.status(200).json({
      message: "success",
      data: JSON.parse(referrersStringified),
      totalCount,
    });
  } catch (err) {
    res.status(500).json({
      message: "error",
      error: err,
    });
  }
};
