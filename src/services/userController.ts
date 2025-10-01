import type { Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../configs/prisma";
import { replaceBigIntToString } from "../utils/hooks";
import { ChainId, TypedRequestQuery } from "../types";
import { pullNativePrices } from "../utils/nativePrice";
import { getNativeDecimals } from "../utils/chainUtils";

type GetAllUsersRequest = {
  page: string;
  limit: string;
  searchByName?: string;
  searchByReferral?: string;
  groupName?: string;
  alpha_user?: string;
  orderBy?:
    | "volume"
    | "count"
    | "ref_weekly_vol"
    | "ref_vol"
    | "ref_weekly_share"
    | "tx_count";
  orderDir?: "DESC" | "ASC" | "asc" | "desc";
};

type GetTurnOverUsersRequest = {
  page: string;
  limit: string;
  duration?: string;
  orderBy?: "volume" | "tx_count";
  orderDir?: "DESC" | "ASC" | "asc" | "desc";
};

type User = {
  id: string;
  full_name: string;
  username: string;
  priority_tip: string;
  snipe_slippage: number;
  created_at: string;
  referral_id: string;
  beta_tester: boolean;
  referred_by: string;
  alias: string;
  rev_share_percent_token_call: number;
  rev_share_percent_user_invite: number;
  alpha_user: boolean;
  blockedBot: boolean;
  weekly_trade_count: number;
  weekly_volume_usd: number;
  referred_by_full_name: string;
  referred_by_username: string;
  group_name: string | null;
  total_trade_volume?: number; // Added property
};

const chains = [
  ChainId.Ethereum,
  ChainId.Solana,
  ChainId.Avalanche,
  ChainId.Blast,
  ChainId.Base,
  ChainId.Arbitrum,
  // ChainId.Fantom,
  ChainId.Abstract,
  ChainId.Bsc,
];

const generateAmountCalculationCases = (
  chainPrices: Record<ChainId, number>,
  useFeeAmount: boolean = false,
  revSharePercentage: string = "1"
) => {
  return chains
    .map((chainId) => {
      const price =
        chainId === ChainId.Abstract
          ? chainPrices[ChainId.Ethereum]
          : chainPrices[chainId];
      const amountField = useFeeAmount ? "T.fee_amount" : "T.native_amount";
      const multiplier = useFeeAmount ? `*${revSharePercentage}/100` : "";

      return `WHEN T.chain_id = ${chainId} THEN ABS(CAST(${amountField} as decimal)${multiplier}*${+price}/${
        10 ** getNativeDecimals(chainId)
      })`;
    })
    .join("\n                ");
};

export const getAllUsers = async (req: Request, res: Response) => {
  try {
    const users = await prisma.user.findMany();
    const usersStringified = JSON.stringify(users, replaceBigIntToString);
    res.status(200).json({
      status: true,
      data: JSON.parse(usersStringified),
    });
  } catch (err) {
    res.status(500).json({
      status: false,
      message: err,
    });
  }
};

export const getUsersByParams = async (
  req: TypedRequestQuery<GetAllUsersRequest>,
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
      searchByName = "",
      searchByReferral = "",
      groupName = "",
      alpha_user = "",
      orderBy,
      orderDir = "ASC",
    } = req.query;
    const alphaFilterActive =
      alpha_user?.toString().toLowerCase() === "true" || alpha_user === "1";
    const pageIndex = Number(page) || 0;
    const limitIndex = Number(limit) || 5;
    const startIndex = pageIndex * limitIndex;
    const order =
      orderBy === undefined
        ? Prisma.sql`U.created_at`
        : orderBy === "volume"
        ? Prisma.sql`WeeklyData.weekly_trade_volume`
        : orderBy === "ref_weekly_vol"
        ? Prisma.sql`RevWeeklyData.rev_weekly_amount`
        : orderBy === "ref_vol"
        ? Prisma.sql`RevTotalData.rev_total_amount`
        : orderBy === "ref_weekly_share"
        ? Prisma.sql`RevWeeklyShareData.rev_weekly_share_amount`
        : Prisma.sql`WeeklyData.weekly_trade_count`;
    const orderDirection =
      orderDir.toUpperCase() === "ASC" ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    const nullDir =
      orderDir.toUpperCase() === "ASC"
        ? Prisma.sql`NULLS FIRST`
        : Prisma.sql`NULLS LAST`;

    const users: User[] = await prisma.$queryRaw`
        SELECT 
          U.*,
          COALESCE(WeeklyData.weekly_trade_count, 0) AS weekly_trade_count,
          COALESCE(WeeklyData.weekly_trade_volume, 0) AS weekly_volume_usd,
          referredByUser.full_name as referred_by_full_name,
          referredByUser.username as referred_by_username,
          RevTotalData.rev_total_amount,
          RevSecondTotalData.rev_second_total_amount,
          RevWeeklyData.rev_weekly_amount,
          RevSecondWeeklyData.rev_second_weekly_amount,
          RevWeeklyShareData.rev_weekly_share_amount,
          G.group_name
        FROM public."User" U
        LEFT JOIN public."Trade" T ON T.user_id = U.id
        LEFT JOIN public."User" referredByUser ON U.referred_by = referredByUser.id
        LEFT JOIN public."Group" G ON U.referred_by = G.group_owner
        LEFT JOIN (
            SELECT 
                user_id,
                COUNT(id) as weekly_trade_count,
                SUM(CASE 
                  ${Prisma.raw(chainCases)}
                  ELSE 0
                END) as weekly_trade_volume
            FROM public."Trade" T
            WHERE T.created_at BETWEEN NOW() - INTERVAL '1 week' AND NOW()
            GROUP BY user_id
        ) AS WeeklyData ON U.id = WeeklyData.user_id
        LEFT JOIN (
          SELECT 
            R.user_id as userId,
            SUM(CASE 
              ${Prisma.raw(chainCases)}
              ELSE 0
            END) as rev_total_amount
          FROM Public."Trade" T
          LEFT JOIN public."RevShare" R ON T.id = R.trade_id
          WHERE T.fee_amount <> '' AND R.rev_share_type <> 'user_invite_second_level'
          GROUP BY R.user_id
        ) AS RevTotalData ON U.id = RevTotalData.userId
        LEFT JOIN (
          SELECT 
            R.user_id as userId,
            SUM(CASE 
              ${Prisma.raw(chainCases)}
              ELSE 0
            END) as rev_second_total_amount
          FROM Public."Trade" T
          LEFT JOIN public."RevShare" R ON T.id = R.trade_id
          WHERE T.fee_amount <> '' AND R.rev_share_type = 'user_invite_second_level'
          GROUP BY R.user_id
        ) AS RevSecondTotalData ON U.id = RevSecondTotalData.userId
        LEFT JOIN (
          SELECT 
            R.user_id as userId,
            SUM(CASE 
              ${Prisma.raw(chainCases)}
              ELSE 0
            END) as rev_weekly_amount
          FROM Public."Trade" T
          LEFT JOIN public."RevShare" R ON T.id = R.trade_id
          WHERE T.fee_amount <> '' AND R.rev_share_type <> 'user_invite_second_level' AND T.created_at BETWEEN NOW() - INTERVAL '1 week' AND NOW()
          GROUP BY R.user_id
        ) AS RevWeeklyData ON U.id = RevWeeklyData.userId
        LEFT JOIN (
          SELECT 
            R.user_id as userId,
            SUM(CASE 
              ${Prisma.raw(chainCases)}
              ELSE 0
            END) as rev_second_weekly_amount
          FROM Public."Trade" T
          LEFT JOIN public."RevShare" R ON T.id = R.trade_id
          WHERE T.fee_amount <> '' AND R.rev_share_type = 'user_invite_second_level' AND T.created_at BETWEEN NOW() - INTERVAL '1 week' AND NOW()
          GROUP BY R.user_id
        ) AS RevSecondWeeklyData ON U.id = RevSecondWeeklyData.userId
        LEFT JOIN (
          SELECT 
            R.user_id as userId,
            SUM(CASE 
              ${Prisma.raw(chainCasesWithFee)}
              ELSE 0
            END) as rev_weekly_share_amount
          FROM Public."Trade" T
          LEFT JOIN public."RevShare" R ON T.id = R.trade_id
          WHERE T.fee_amount <> '' AND T.created_at BETWEEN NOW() - INTERVAL '1 week' AND NOW()
          GROUP BY R.user_id
        ) AS RevWeeklyShareData ON U.id = RevWeeklyShareData.userId
        WHERE (
          ${searchByName.trim()} = '' OR
          U.username ILIKE ${"%" + searchByName.trim() + "%"} OR
          U.full_name ILIKE ${"%" + searchByName.trim() + "%"}
        ) AND  (
          ${searchByReferral.trim()} = '' OR
          U.referred_by = ${BigInt(searchByReferral)} OR
          U.id = ${BigInt(searchByReferral)}
        ) AND (
          ${groupName.trim()} = '' OR
          G.group_name ILIKE ${"%" + groupName.trim() + "%"}
        ) AND (
          ${alphaFilterActive} = false OR U.alpha_user = true
        )
        GROUP BY U.id, referredByUser.full_name, referredByUser.username, WeeklyData.weekly_trade_count, WeeklyData.weekly_trade_volume, RevTotalData.rev_total_amount, RevWeeklyData.rev_weekly_amount, RevWeeklyShareData.rev_weekly_share_amount, RevSecondTotalData.rev_second_total_amount, RevSecondWeeklyData.rev_second_weekly_amount, G.group_name
        ORDER BY ${order} ${orderDirection} ${nullDir}
        LIMIT ${limitIndex} OFFSET ${startIndex}
      `;
    const totalCountResult = await prisma.$queryRaw<{ count: bigint }[]>`
        SELECT COUNT(*)::bigint as count
        FROM public."User" U
        LEFT JOIN public."Group" G ON U.referred_by = G.group_owner
        WHERE (
          ${searchByName.trim()} = '' OR
          U.username ILIKE ${"%" + searchByName.trim() + "%"} OR
          U.full_name ILIKE ${"%" + searchByName.trim() + "%"}
        ) AND  (
          ${searchByReferral.trim()} = '' OR
          U.referred_by = ${BigInt(searchByReferral || "0")} OR
          U.id = ${BigInt(searchByReferral || "0")}
        ) AND (
          ${groupName.trim()} = '' OR
          G.group_name ILIKE ${"%" + groupName.trim() + "%"}
        ) AND (
          ${alphaFilterActive} = false OR U.alpha_user = true
        )
      `;
    const totalCount = Number(totalCountResult[0]?.count ?? 0);

    const usersStringified = JSON.stringify(users, replaceBigIntToString);

    return res.status(200).json({
      message: "success",
      data: JSON.parse(usersStringified),
      totalCount,
    });
  } catch (err) {
    res.status(500).json({
      message: "error",
      error: err,
    });
  }
};

export const getUser = async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: BigInt(req.params.id) },
    });
    const referrer = await prisma.user.findUnique({
      where: { id: user?.referred_by },
      select: { full_name: true, username: true },
    });

    const group = await prisma.group.findFirst({
      where: { group_owner: user?.referred_by },
    });

    const usersStringified = JSON.stringify(
      {
        ...user,
        referred_by_full_name: referrer?.full_name,
        referred_by_username: referrer?.username,
        group_name: group?.group_name || null,
      },
      replaceBigIntToString
    );

    return res.status(200).json({
      message: "success",
      data: JSON.parse(usersStringified),
    });
  } catch (err) {
    res.status(500).json({
      message: "error",
      error: err,
    });
  }
};

export const updateUser = async (req: Request, res: Response) => {
  try {
    const userData = req.body;
    const user = await prisma.user.update({
      where: { id: BigInt(req.params.id) },
      data: {
        referral_id: userData.referral_id,
        beta_tester: userData.beta_tester,
        referred_by: userData.referred_by,
        alpha_user: userData.alpha_user,

        rev_share_percent_user_invite: Math.min(
          Math.max(0, parseInt(userData.rev_share_percent_user_invite) || 0),
          50
        ),
        rev_share_percent_token_call: Math.min(
          Math.max(0, parseInt(userData.rev_share_percent_token_call) || 0),
          50
        ),
      },
    });

    const usersStringified = JSON.stringify(user, replaceBigIntToString);

    return res.status(200).json({
      message: "Successfully Updated User Information!",
      data: JSON.parse(usersStringified),
    });
  } catch (err) {
    res.status(500).json({
      message: "error",
      error: err,
    });
  }
};

export const deleteUser = async (req: Request, res: Response) => {
  const { id } = req.params;
  let user = await prisma.user.findFirst({
    where: {
      id: BigInt(id),
    },
  });
  if (!user)
    return res.status(200).json({
      status: false,
    });

  try {
    let response = await prisma.userStatistics.deleteMany({
      where: {
        user_id: BigInt(id),
      },
    });
    response = await prisma.userSettings.deleteMany({
      where: {
        user_id: BigInt(id),
      },
    });
    response = await prisma.wallet.deleteMany({
      where: {
        user_id: BigInt(id),
      },
    });
    response = await prisma.trade.deleteMany({
      where: {
        user_id: BigInt(id),
      },
    });
    response = await prisma.revShare.deleteMany({
      where: {
        user_id: BigInt(id),
      },
    });
    //buy token setting
    response = await prisma.buyTokenSettings.deleteMany({
      where: {
        user_id: BigInt(id),
      },
    });
    //sell token setting
    response = await prisma.sellTokenSettings.deleteMany({
      where: {
        user_id: BigInt(id),
      },
    });
    //delete limit order
    response = await prisma.limitOrder.deleteMany({
      where: {
        user_id: BigInt(id),
      },
    });
    //delete snipe order
    response = await prisma.snipeOrder.deleteMany({
      where: {
        user_id: BigInt(id),
      },
    });
    //delete token referral
    response = await prisma.tokenReferral.deleteMany({
      where: {
        user_id: BigInt(id),
      },
    });
    //delete trade
    response = await prisma.trade.deleteMany({
      where: {
        user_id: BigInt(id),
      },
    });
    //delete transfer wallet
    response = await prisma.transferWallet.deleteMany({
      where: {
        user_id: BigInt(id),
      },
    });
    //delete access code
    response = await prisma.accessCode.deleteMany({
      where: {
        user_id: BigInt(id),
      },
    });
    //delete revshare claim history
    response = await prisma.revShareClaimHistory.deleteMany({
      where: {
        user_id: BigInt(id),
      },
    });
    //delete user action
    response = await prisma.userAction.deleteMany({
      where: {
        user_id: BigInt(id),
      },
    });
    //delete group status
    response = await prisma.groupStatus.deleteMany({
      where: {
        user_id: BigInt(id),
      },
    });
    //delete impersonation
    response = await prisma.impersonations.deleteMany({
      where: {
        user_id: BigInt(id),
      },
    });
    let resp = await prisma.user.deleteMany({
      where: {
        id: BigInt(id),
      },
    });
    res.status(200).json({
      status: true,
    });
  } catch (err) {
    console.log("error", err);
  }
};

export const getTurnOverUsers = async (
  req: TypedRequestQuery<GetTurnOverUsersRequest>,
  res: Response
) => {
  try {
    const chainPrices = await pullNativePrices();
    const chainCases = generateAmountCalculationCases(chainPrices);

    const { page, limit, duration, orderBy, orderDir = "ASC" } = req.query;
    const pageIndex = Number(page) || 0;
    const limitIndex = Number(limit) || 5;
    const startIndex = pageIndex * limitIndex;
    const duration2X = Number(duration) * 2;
    let order;
    switch (orderBy) {
      case "volume":
        order = `total_trade_volume`;
        break;
      case "tx_count":
        order = `total_tx_count`;
        break;
      default:
        order = `U.created_at`;
        break;
    }
    const orderDirection = orderDir.toUpperCase() === "ASC" ? `ASC` : `DESC`;
    const query_string = `
      SELECT
        U.*,
        -- Trade volume for the last 'x' days
        COALESCE(SUM(CASE 
            WHEN T.created_at >= NOW() - INTERVAL '${duration} days' THEN
                CASE 
                    ${chainCases}
                    ELSE 0
                END
            ELSE 0
        END), 0) AS trade_volume_duration_x,

        -- Transaction count for the last 'x' days
        COUNT(CASE 
            WHEN T.created_at >= NOW() - INTERVAL '${duration} days' THEN T.id
            ELSE NULL
        END) AS duration_x_tx_count,

        -- Trade volume for the last '2 X duration' days
        COALESCE(SUM(CASE 
            WHEN T.created_at >= NOW() - INTERVAL '${duration2X} days' THEN
                CASE 
                    ${chainCases}
                    ELSE 0
                END
            ELSE 0
        END), 0) AS trade_volume_duration2x,

        -- Transaction count for the last '2 X duration' days
        COUNT(CASE 
            WHEN T.created_at >= NOW() - INTERVAL '${duration2X} days' THEN T.id
            ELSE NULL
        END) AS duration2x_tx_count,

        -- Total trade volume
        COALESCE(SUM(CASE 
            ${chainCases}
            ELSE 0
        END), 0) AS total_trade_volume,

        -- Total transaction count
        COUNT(T.id) AS total_tx_count
      FROM
          public."User" U
      LEFT JOIN
          public."Trade" T
      ON
          U.id = T.user_id
      GROUP BY
        U.id, U.username, U.full_name, U.created_at
      HAVING
          COUNT(CASE WHEN T.created_at >= NOW() - INTERVAL '${duration} days' THEN T.id ELSE NULL END) = 0
          AND COUNT(CASE WHEN T.created_at >= NOW() - INTERVAL '${duration2X} days' THEN T.id ELSE NULL END) > 0
      ORDER BY ${order} ${orderDirection}
      LIMIT ${limitIndex} OFFSET ${startIndex}
    `;
    // console.log("query_string", query_string);
    const users: User[] = await prisma.$queryRawUnsafe(query_string);
    // console.log("users", users);
    const totalCountQuery = `
      SELECT COUNT(*)
      FROM
      (
        SELECT
          U.id
        FROM
        (
          SELECT
            U.id
          FROM
              public."User" U
          LEFT JOIN
              public."Trade" T
          ON
              U.id = T.user_id
          GROUP BY
            U.id, U.username, U.full_name, U.created_at
          HAVING
            COUNT(CASE WHEN T.created_at >= NOW() - INTERVAL '${duration} days' THEN T.id ELSE NULL END) = 0
            AND COUNT(CASE WHEN T.created_at >= NOW() - INTERVAL '${duration2X} days' THEN T.id ELSE NULL END) > 0
        ) U
      ) AS total_count_query;
    `;
    const totalCountResult = await prisma.$queryRawUnsafe(totalCountQuery);

    // Extract and convert the BigInt count to a Number
    const totalCount = (totalCountResult as { count: bigint }[])[0]?.count
      ? Number((totalCountResult as { count: bigint }[])[0].count)
      : 0;

    // Format users data
    const usersFormatted = users.map((user) => ({
      ...user,
      total_trade_volume: parseFloat(
        String(user.total_trade_volume ?? "0")
      ).toFixed(2), // Format to 2 decimal places
      created_at: new Date(user.created_at).toISOString().split("T")[0], // Format date to YYYY-MM-DD
    }));

    const usersStringified = JSON.stringify(
      usersFormatted,
      replaceBigIntToString
    );

    return res.status(200).json({
      message: "success",
      data: JSON.parse(usersStringified),
      totalCount, // Now totalCount is a regular number
    });
  } catch (err) {
    res.status(500).json({
      message: "error",
      error: err,
    });
  }
};
