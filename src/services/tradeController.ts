import { prisma } from "../configs/prisma";
import type { Request, Response } from "express";
import { replaceBigIntToString } from "../utils/hooks";
import { CHAIN_NAME_TO_ID, DEV_CHAIN_IDS } from "../utils/chainUtils";
import { LowercaseChainName } from "../types";

export const getAllTrades = async (req: Request, res: Response) => {
  try {
    const {
      page,
      limit,
      user_id,
      username,
      full_name,
      referred_by,
      chain_name,
      wallet_address,
      token_address,
      order_type,
      order_id,
    } = req.query;

    const trim = (unknown: unknown) =>
      typeof unknown === "string" ? unknown.trim() : undefined;

    const pageIndex = parseInt(trim(page) as string) || 0;
    const limitIndex = parseInt(trim(limit) as string) || 10;
    const startIndex = pageIndex * limitIndex;

    const whereClause: any = {
      AND: [{ chain_id: { notIn: DEV_CHAIN_IDS } }],
    };

    const _chainName = trim(chain_name);
    if (_chainName) {
      const chainId =
        CHAIN_NAME_TO_ID[_chainName.toLowerCase() as LowercaseChainName];
      if (chainId) {
        whereClause.AND.push({ chain_id: chainId });
      } else {
        return res.status(400).json({ message: "Invalid chain_name provided" });
      }
    }

    const _walletAddress = trim(wallet_address);
    if (_walletAddress) {
      whereClause.AND.push({ wallet_address: { equals: _walletAddress } });
    }

    const _tokenAddress = trim(token_address);
    if (_tokenAddress) {
      whereClause.AND.push({ token_address: { equals: _tokenAddress } });
    }

    const _orderType = trim(order_type);
    if (_orderType) {
      whereClause.AND.push({ order_type: { equals: _orderType } });
    }

    const _orderId = trim(order_id);
    if (_orderId) {
      whereClause.AND.push({ order_id: { equals: _orderId } });
    }

    const userWhereClause: any = {};
    let hasUserFilters = false;

    const _username = trim(username);
    if (_username) {
      userWhereClause.username = { equals: _username };
      hasUserFilters = true;
    }

    const _fullName = trim(full_name);
    if (_fullName) {
      userWhereClause.full_name = { equals: _fullName };
      hasUserFilters = true;
    }

    const _referredBy = trim(referred_by);
    if (_referredBy) {
      if (!/^\d+$/.test(_referredBy)) {
        return res
          .status(400)
          .json({ message: "Invalid referred_by provided" });
      }
      userWhereClause.referred_by = BigInt(_referredBy);
      hasUserFilters = true;
    }

    let filteredUserIds: bigint[] | null = null;

    if (hasUserFilters) {
      const matchedUsers = await prisma.user.findMany({
        where: userWhereClause,
        select: { id: true },
      });
      filteredUserIds = matchedUsers.map((u) => u.id);
    }

    const _userId = trim(user_id);
    if (_userId) {
      if (!/^\d+$/.test(_userId)) {
        return res.status(400).json({ message: "Invalid user_id provided" });
      }
      const uid = BigInt(_userId);
      if (filteredUserIds) {
        filteredUserIds = filteredUserIds.filter((id) => id === uid);
      } else {
        filteredUserIds = [uid];
      }
    }

    if (filteredUserIds !== null) {
      if (filteredUserIds.length === 0) {
        return res
          .status(200)
          .json({ message: "success", data: [], totalCount: 0 });
      }
      whereClause.AND.push({ user_id: { in: filteredUserIds } });
    }

    const trades = await prisma.trade.findMany({
      skip: startIndex,
      take: limitIndex,
      orderBy: { created_at: "desc" },
      where: whereClause,
    });

    const userIds = trades.map((trade) => trade.user_id);
    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: {
        id: true,
        username: true,
        full_name: true,
        referred_by: true,
      },
    });

    const tradesWithUserInfo = trades.map((trade) => {
      const matchingUser = users.find((user) => user.id === trade.user_id);
      return {
        ...trade,
        username: matchingUser ? matchingUser.username : null,
        full_name: matchingUser ? matchingUser.full_name : null,
        referred_by: matchingUser ? matchingUser.referred_by : null,
      };
    });

    const totalCount = await prisma.trade.count({
      where: whereClause,
    });

    const tradesStringified = JSON.stringify(
      tradesWithUserInfo,
      replaceBigIntToString
    );

    return res.status(200).json({
      message: "success",
      data: JSON.parse(tradesStringified),
      totalCount,
    });
  } catch (err) {
    res.status(500).json({ message: "error", error: err });
  }
};
