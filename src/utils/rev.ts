import { prisma } from "../configs/prisma";
import { ChainId } from "../types";
import { getNativeDecimals } from "./chainUtils";
import { pullNativePrices } from "./nativePrice";

type RevDataPerChain = {
  chain_id: number;
  rev_share_type: string;
  rev_amount: number;
};

type RevDataFormatted = {
  token_call_fee: number;
  user_invite_fee: number;
};

export const getRevShareData = async (user_id: number) => {
  const chainPrices = await pullNativePrices();

  const revData: RevDataPerChain[] = await prisma.$queryRaw`
      SELECT T.chain_id, R.rev_share_type, SUM(R.rev_share_percentage * ABS(CAST(T.fee_amount as decimal) / 10)) AS rev_amount
      FROM public."RevShare" R
      LEFT JOIN public."Trade" T ON T.id = R.trade_id
      WHERE R.user_id = ${user_id} AND T.fee_amount <> ''
      GROUP BY R.rev_share_type, T.chain_id
    `;

  let totalUsd = 0;
  const formattedRevData: Record<ChainId, RevDataFormatted> = revData.reduce(
    (acc: Record<ChainId, RevDataFormatted>, current: RevDataPerChain) => {
      const chainId = current.chain_id as ChainId;
      if (!acc[chainId]) {
        acc[chainId] = { token_call_fee: 0, user_invite_fee: 0 };
      }
      const amount =
        (current.rev_amount * 10) /
        10 ** getNativeDecimals(current.chain_id) /
        10 ** 2;
      if (current.rev_share_type === "token_call")
        acc[chainId].token_call_fee += amount;
      else if (
        current.rev_share_type === "user_invite" ||
        current.rev_share_type === "user_invite_second_level"
      ) {
        acc[chainId].user_invite_fee += amount;
      }

      return acc;
    },
    {} as any
  );

  return formattedRevData;
};

export const getWeeklyRevShareData = async (user_id: number) => {
  const revData: RevDataPerChain[] = await prisma.$queryRaw`
      SELECT T.chain_id, R.rev_share_type, SUM(R.rev_share_percentage * ABS(CAST(T.fee_amount as decimal) / 10)) AS rev_amount
      FROM public."RevShare" R
      LEFT JOIN public."Trade" T ON T.id = R.trade_id
      WHERE R.user_id = ${user_id} AND T.fee_amount <> '' AND T.created_at BETWEEN NOW() - INTERVAL '1 week' AND NOW()
      GROUP BY R.rev_share_type, T.chain_id
    `;

  const formattedRevData: Record<ChainId, RevDataFormatted> = revData.reduce(
    (acc: Record<ChainId, RevDataFormatted>, current: RevDataPerChain) => {
      const chainId = current.chain_id as ChainId;
      if (!acc[chainId]) {
        acc[chainId] = { token_call_fee: 0, user_invite_fee: 0 };
      }
      const amount =
        (current.rev_amount * 10) /
        10 ** getNativeDecimals(current.chain_id) /
        10 ** 2;
      if (current.rev_share_type === "token_call")
        acc[chainId].token_call_fee += amount;
      else if (
        current.rev_share_type === "user_invite" ||
        current.rev_share_type === "user_invite_second_level"
      ) {
        acc[chainId].user_invite_fee += amount;
      }

      return acc;
    },
    {} as any
  );

  return formattedRevData;
};
