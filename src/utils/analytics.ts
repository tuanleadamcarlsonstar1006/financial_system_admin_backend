import { prisma } from "../configs/prisma";
import { ChainId } from "../types";
import { getNativeDecimals } from "./chainUtils";

export type queryVolumeType = {
  sum: number;
}[];

export const getVolume = async (selectedDate: string, chainId: number) => {
  const startOfDay = new Date(parseInt(selectedDate));
  startOfDay.setUTCHours(0, 0, 0, 0);

  const endOfDay = new Date(parseInt(selectedDate));
  endOfDay.setUTCHours(23, 59, 59, 999);

  const decimal = Math.pow(10, getNativeDecimals(chainId as ChainId));

  const totalVolume: queryVolumeType = await prisma.$queryRaw`
    SELECT sum(abs(native_amount::float / ${decimal}))
    FROM public."Trade"
    WHERE created_at >= ${startOfDay} AND created_at <= ${endOfDay} AND chain_id = 1`;

  const buyVolume: queryVolumeType = await prisma.$queryRaw`
    SELECT sum(abs(native_amount::float / ${decimal}))
    FROM public."Trade"
    WHERE type = 'buy' AND created_at >= ${startOfDay} AND created_at <= ${endOfDay} AND chain_id = 1`;

  const sellVolume: queryVolumeType = await prisma.$queryRaw`
    SELECT sum(abs(native_amount::float / ${decimal}))
    FROM public."Trade"
    WHERE type = 'sell' AND created_at >= ${startOfDay} AND created_at <= ${endOfDay} AND chain_id = 1`;

  const snipeVolume: queryVolumeType = await prisma.$queryRaw`
    SELECT sum(abs(native_amount::float / ${decimal}))
    FROM public."Trade"
    WHERE order_type = 'snipe' AND created_at >= ${startOfDay} AND created_at <= ${endOfDay} AND chain_id = 1`;

  return {
    totalVolume: totalVolume[0].sum,
    buyVolume: buyVolume[0].sum,
    sellVolume: sellVolume[0].sum,
    snipeVolume: snipeVolume[0].sum,
  };
};
