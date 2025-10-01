import { prisma } from "../configs/prisma";
import type { Request, Response } from "express";
import { TypedRequestQuery } from "../types";
import { getVolume, queryVolumeType } from "../utils/analytics";

export const getOverallETHVolume = async (req: Request, res: Response) => {
  try {
    const totalVolume: queryVolumeType = await prisma.$queryRaw`
      SELECT sum(abs(native_amount::float / 1000000000000000000))
      FROM public."Trade"
      WHERE chain_id = 1`;
    const buyVolume: queryVolumeType = await prisma.$queryRaw`
      SELECT sum(abs(native_amount::float / 1000000000000000000))
      FROM public."Trade"
      WHERE type = 'buy' AND chain_id = 1`;
    const sellVolume: queryVolumeType = await prisma.$queryRaw`
      SELECT sum(abs(native_amount::float / 1000000000000000000))
      FROM public."Trade"
      WHERE type = 'sell' AND chain_id = 1`;
    const snipeVolume: queryVolumeType = await prisma.$queryRaw`
      SELECT sum(abs(native_amount::float / 1000000000000000000))
      FROM public."Trade"
      WHERE order_type = 'snipe' AND chain_id = 1`;

    res.status(200).json({
      message: "success",
      data: {
        totalVolume: totalVolume[0].sum,
        buyVolume: buyVolume[0].sum,
        sellVolume: sellVolume[0].sum,
        snipeVolume: snipeVolume[0].sum,
      },
    });
  } catch (error) {
    res.status(500).json({
      message: "error",
      error,
    });
  }
};

export const getOverallSolVolume = async (req: Request, res: Response) => {
  try {
    const totalVolume: queryVolumeType = await prisma.$queryRaw`
      SELECT sum(abs(native_amount::float / 1000000000))
      FROM public."Trade"
      WHERE chain_id = 1399811149`;
    const buyVolume: queryVolumeType = await prisma.$queryRaw`
      SELECT sum(abs(native_amount::float / 1000000000))
      FROM public."Trade"
      WHERE type = 'buy' AND chain_id = 1399811149`;
    const sellVolume: queryVolumeType = await prisma.$queryRaw`
      SELECT sum(abs(native_amount::float / 1000000000))
      FROM public."Trade"
      WHERE type = 'sell' AND chain_id = 1399811149`;
    const snipeVolume: queryVolumeType = await prisma.$queryRaw`
      SELECT sum(abs(native_amount::float / 1000000000))
      FROM public."Trade"
      WHERE order_type = 'snipe' AND chain_id = 1399811149`;

    res.status(200).json({
      message: "success",
      data: {
        totalVolume: totalVolume[0].sum,
        buyVolume: buyVolume[0].sum,
        sellVolume: sellVolume[0].sum,
        snipeVolume: snipeVolume[0].sum,
      },
    });
  } catch (error) {
    res.status(500).json({
      message: "error",
      error,
    });
  }
};

export const getEthVolumePerDay = async (
  req: TypedRequestQuery<{ date: string }>,
  res: Response
) => {
  try {
    const selectedDate: string = req.query.date || "";
    if (!selectedDate) {
      throw new Error("Select a date to see corresponding data!");
    }
    const data = await getVolume(selectedDate, 1);
    res.status(200).json({ message: "success", data });
  } catch (error: any) {
    res.status(500).json({
      message: "error",
      error: error.toString(),
    });
  }
};

export const getSolVolumePerDay = async (
  req: TypedRequestQuery<{ date: string }>,
  res: Response
) => {
  try {
    const selectedDate: string = req.query.date || "";
    if (!selectedDate) {
      throw new Error("Select a date to see corresponding data!");
    }
    const data = await getVolume(selectedDate, 1399811149);
    res.status(200).json({ message: "success", data });
  } catch (error: any) {
    res.status(500).json({
      message: "error",
      error: error.toString(),
    });
  }
};
