import type { Request, Response } from "express";
import { prisma } from "../configs/prisma";

interface User {
  id: string;
  full_name: string;
  username: string;
  // Add any other user fields you need
}

interface GroupInfo {
  group_id: number;
  group_name: string;
  invite_code: string;
  group_owner: string;
  created_at: Date;
  users: User[]; // Array of User objects
}
export const getAllGroups = async (req: Request, res: Response) => {
  try {
    const { page, limit, filter } = req.query;
    const pageIndex = Number(page) || 0;
    const limitIndex = Number(limit) || 5;
    const startIndex = pageIndex * limitIndex;
    let whereClause = {}; // Initialize whereClause

    if (filter === undefined) {
      console.log("Filter is undefined"); // Or handle it differently as needed
    } else if (filter && filter !== "") {
      whereClause = { group_name: { contains: filter } };
    }
    const groups = await prisma.group.findMany({
      skip: startIndex,
      take: limitIndex,
      where: whereClause,
      orderBy: {
        created_at: "desc",
      },
    });

    const groupIds = groups.map((group) => group.id);
    const userCounts = await prisma.groupStatus.groupBy({
      by: ["group_id"],
      _count: {
        user_id: true,
      },
      where: {
        group_id: {
          in: groupIds,
        },
      },
    });

    const userCountMap = new Map<number, number>();
    userCounts.forEach((item) => {
      userCountMap.set(item.group_id, item._count.user_id);
    });

    const GroupList = groups.map((group) => ({
      ...group,
      group_owner: group.group_owner.toString(),
      user_count: userCountMap.get(group.id) || 0,
    }));

    const totalGroups = await prisma.group.count();

    return res.status(200).json({
      status: true,
      data: GroupList,
      total: totalGroups,
    });
  } catch (err) {
    console.error("Error in getAllGroups:", err);
    return res.status(500).json({
      message: "error",
      error: err,
    });
  }
};

export const getGroup = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const group = await prisma.group.findFirst({
      where: {
        id: Number(id),
      },
    });
    if (!group)
      return res.status(200).json({
        status: true,
        data: null,
      });
    const groupUsers = await prisma.groupStatus.findMany({
      where: {
        group_id: Number(id),
      },
      include: {
        user: {
          select: {
            id: true,
            full_name: true,
            username: true,
          },
        },
      },
    });
    let groupInfo: GroupInfo = {
      group_id: 0,
      group_name: "",
      invite_code: "",
      group_owner: "",
      created_at: new Date(),
      users: [],
    };

    groupInfo.group_id = group.id;
    groupInfo.group_name = group.group_name;
    groupInfo.invite_code = group.invite_code;
    groupInfo.group_owner = group.group_owner.toString();
    groupInfo.created_at = group.created_at;
    groupUsers.forEach((item) => {
      groupInfo.users.push({
        id: item.user.id.toString(),
        full_name: item.user.full_name,
        username: item.user.username,
      });
    });
    return res.status(200).json({
      status: true,
      data: groupInfo,
    });
  } catch (err) {
    res.status(500).json({
      status: false,
      error: err,
    });
  }
};

export const updateGroup = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { groupName, groupOwner, inviteCode } = req.body;
    let result = await prisma.group.update({
      where: {
        id: Number(id),
      },
      data: {
        group_name: groupName,
        group_owner: BigInt(groupOwner),
        invite_code: inviteCode,
      },
    });
    if (result)
      return res.status(200).json({
        status: true,
        message: "Updated Group Information!",
      });
    else
      return res.status(200).json({
        status: false,
        message: "failed Group Information!",
      });
  } catch (err) {
    console.log("error", err);
    res.status(500).json({
      status: false,
      message: "failed Group Information!",
      error: err,
    });
  }
};

export const addGroup = async (req: Request, res: Response) => {
  try {
    const { groupName } = req.body;
    const groupOne = await prisma.group.findFirst({
      where: {
        group_name: groupName,
      },
    });
    if (groupOne)
      return res.status(200).json({
        status: false,
        message: "Same Group Exists!",
      });
    await prisma.group.create({ data: { group_name: groupName } });
    return res.status(200).json({
      status: true,
      message: `Group Added!`,
    });
  } catch (err) {
    res.status(500).json({
      message: "error",
      error: err,
    });
  }
};

export const deleteGroup = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const result = await prisma.group.delete({
      where: {
        id: Number(id),
      },
    });
    res.status(200).json({
      status: true,
      data: result,
    });
  } catch (err) {
    res.status(500).json({
      status: false,
      message: err,
    });
  }
};

export const deleteGroupUser = async (req: Request, res: Response) => {
  try {
    const { groupId, userId } = req.body;
    const result = await prisma.groupStatus.deleteMany({
      where: {
        group_id: groupId,
        user_id: userId,
      },
    });
    if (result) {
      return res.status(200).json({
        status: true,
        message: "removed!",
      });
    }
    return res.status(200).json({
      status: false,
      message: "not removed!",
    });
  } catch (err) {
    console.log("error", err);
    return res.status(500).json({
      status: false,
      message: "server error",
    });
  }
};

export const addGroupUser = async (req: Request, res: Response) => {
  const { groupId, userId } = req.body;

  // Validate input
  if (!groupId || !userId) {
    return res.status(400).json({
      status: false,
      message: "groupId and userId are required.",
    });
  }

  try {
    let count = await prisma.groupStatus.count({
      where: {
        group_id: groupId,
        user_id: userId,
      },
    });
    if (count) {
      return res.status(200).json({
        status: false,
        message: "already in this group",
      });
    }
    // Create a new GroupStatus entry
    let result = await prisma.groupStatus.create({
      data: {
        group_id: groupId,
        user_id: userId,
        use_pnl: true, // Set default values as needed
        approved: true, // Set default values as needed
      },
    });
    if (result)
      return res.status(201).json({
        status: true,
        message: "added!", // Optionally return the created entry
      });
    else
      return res.status(500).json({
        status: false,
        message: "can't add database",
      });
  } catch (error) {
    console.error("Error adding user to group:", error);
    res.status(500).json({
      status: false,
      message: "An error occurred while adding the user to the group.",
    });
  }
};
