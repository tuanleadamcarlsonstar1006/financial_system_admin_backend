import type { Request, Response } from "express";
import { prisma } from "../configs/prisma";
import { getEmailFromToken } from "../middlewares/isAuth.middleware";
import { nodeEnv } from "../configs/constants";

export const getAllImpersonations = async (
  req: Request,
  res: Response
) => {
  try {
    const impersonations = await prisma.impersonations.findMany()
    const serializedimpersonations = impersonations.map(pair => ({
      ...pair,
      user_id: pair.user_id.toString(),
      dest_id: pair.dest_id.toString()
    }))
    return res.status(200).json({
      status: true,
      data: serializedimpersonations
    })

  } catch (err) {
    console.log("err", err)
    return res.status(500).json({
      status: false,
      message: "error",
      error: err,
    });
  }
};

export const getImpersonation = async (req: Request, res: Response) => {
  try {
    const { id } = req.params
    const impersonation = await prisma.impersonations.findFirst({
      where: {
        user_id: BigInt(id)
      }
    })
    if (!impersonation) return res.status(200).json({
      status: true,
      data: null
    });
    return res.status(200).json({
      status: true,
      data: impersonation
    });
  } catch (err) {
    res.status(500).json({
      status: false,
      error: err,
    });
  }
};

export const updateImpersonation = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { userId, destId } = req.body;
    let result = await prisma.impersonations.update({
      where: {
        id: Number(id)
      },
      data: {
        user_id: BigInt(userId),
        dest_id: BigInt(destId)
      }
    })
    if (result)
      return res.status(200).json({
        status: true,
        message: "Updated Impersonation!"
      });
    else
      return res.status(200).json({
        status: false,
        message: "failed Impersonation!"
      });
  } catch (err) {
    console.log("error", err)
    res.status(500).json({
      status: false,
      message: "failed Group Information!",
      error: err
    });
  }
};

export const addImpersonation = async (req: Request, res: Response) => {
  try {
    const auth = req.headers.authorization;
    const token = (auth ?? "").split(" ")[1];
    const email = await getEmailFromToken(token ?? "");
    const allowedEmail = nodeEnv === "development" ? ['chani@looter.ai'] : ['snoopy@looter.ai', 'chaz@looter.ai'];

    if (!email || !allowedEmail.includes(email)) {
      return res.status(200).json({
        status: false,
        message: `${email || 'Undefined email'} is not allowed for impersonation`
      });
    }
    
    const { orgId, destId } = req.body;
    const result = await prisma.impersonations.findMany();
    if(!result.length) {
      const impersonation = await prisma.impersonations.findFirst({
        where: {
          user_id: orgId
        }
      });
      if (impersonation) return res.status(200).json({
        status: false,
        message: "Same User Exists!"
      })
      await prisma.impersonations.create({ data: { user_id: orgId, dest_id: destId } })
      return res.status(200).json({
        status: true,
        message: `Impersonation Added!`
      })
    } 
    return res.status(200).json({
      status: false,
      message: "Impersonation Exist!"
    })
    
  } catch (err) {
    res.status(500).json({
      message: "error",
      error: err
    });
  }
}

export const deleteImpersonation = async (req: Request, res: Response) => {
  try {
    const auth = req.headers.authorization;
    const token = (auth ?? "").split(" ")[1];
    const email = await getEmailFromToken(token ?? "");
    const allowedEmail = nodeEnv === "development" ? ['chani@looter.ai'] : ['snoopy@looter.ai', 'chaz@looter.ai']; // + 

    if (!email || !allowedEmail.includes(email)) {
      return res.status(200).json({
        status: false,
        message: `${email || 'Undefined email'} is not allowed for impersonation`
      });
    }
    const { id } = req.params
    const result = await prisma.impersonations.delete({
      where: {
        id: Number(id)
      }
    })
    const serializedResult = {
      ...result,
      user_id: result.user_id.toString(),
      dest_id: result.dest_id.toString()
    }
    res.status(200).json({
      status: true,
      data: serializedResult
    })
  } catch (err) {
    console.log("err", err);
    res.status(500).json({
      status: false,
      message: err
    })
  }
}