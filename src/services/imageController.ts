import type { Request, Response } from "express";
import nodeHtmlToImage from "node-html-to-image";
import qrcode from "qrcode";
import axios from "axios";
const baseURL = "https://looter-pnls.vercel.app";

let html: string;

const loadAssets = async (pnlName: string, isProfit: boolean) => {
  const theme = `looter-pnl-${pnlName}`;
  const pnlType = isProfit ? "profit" : "loss";
  const response = await axios.get(
    `${baseURL}/${theme}/${pnlType}/index.html`,
    { responseType: "text" }
  );
  html = absolutify(response.data, `${baseURL}/${theme}/${pnlType}/`);
  html = absolutifyCSS(html, `${baseURL}/${theme}/${pnlType}/`);
};

export const getPNLCardImage = async (req: Request, res: Response) => {
  const {
    username,
    userAvatar,
    soldOrCurrent,
    pnlDesign,
    tokenSymbol,
    orderDuration,
    referral,
    pnlPercentage,
    pnlUSD,
    pnlNative,
    boughtNative,
    boughtUSD,
    soldNative,
    holdingValue,
    holdingCost,
    holdingCostUSD,
    holdingUSD,
    entryValue,
    currentValue,
    priceOrMcText,
  } = req.query;
  if (!pnlDesign) {
    throw new Error("PNL Design is required");
  }
  const pnlName = pnlDesign.toString().toLowerCase().replace(" ", "_");
  const isProfit = req.query.isProfit === "true"; // true | false
  const showOrHidePnlAmount = req.query.showOrHidePnlAmount === "true"; // true | false
  const showBoughtNative = req.query.showBoughtNative === "true";
  const showOrHideUserName = req.query.showOrHideUserName === "true";
  const multipler = (100.0 + Number(pnlPercentage)) / 100.0;
  // loading theme
  await loadAssets(pnlName, isProfit);
  try {
    const inviteLink = `https://t.me/looter_ai_bot?start=use_${referral}`;
    const qrImage = await qrcode.toString(inviteLink, {
      type: "svg",
      margin: 2,
      scale: 100,
    });
    const base64qr = Buffer.from(qrImage).toString("base64");
    if (!userAvatar || typeof userAvatar !== "string") {
      throw new Error("Invalid or missing userAvatar URL");
    }
    const response = await axios.get(userAvatar, {
      responseType: "arraybuffer",
    });
    const userAvatarBase64 = Buffer.from(response.data).toString("base64");
    const image = await nodeHtmlToImage({
      html,
      content: {
        isUPNL: soldOrCurrent === "Current" ? true : false, // unrealized or realized
        username: showOrHideUserName ? username : "",
        userAvatar: `data:image/png;base64,${userAvatarBase64}`,
        // backgroundFrame: "data:image/jpg+xml;base64," + base64BackgroundFrame,
        tokenSymbol: `$${tokenSymbol}`,
        entryValueText: `Entry ${priceOrMcText}`,
        entryValue,
        multipler: `${multipler.toFixed(2)}x`,
        boughtNative: showBoughtNative ? boughtNative : "Hidden",
        boughtUSD: showBoughtNative ? boughtUSD : "Hidden",
        holdingCost: showBoughtNative ? holdingCost : "Hidden",
        holdingCostUSD: showBoughtNative ? holdingCostUSD : "Hidden",
        holdingUSD,
        holdingValue: showOrHidePnlAmount ? holdingValue : "Hidden",
        soldNative: showOrHidePnlAmount ? soldNative : "Hidden",
        currentValue,
        currentValueText: `Current ${priceOrMcText}`,
        orderDuration,
        referral,
        pnlPercentage: isProfit ? `+${pnlPercentage}%` : `${pnlPercentage}%`,
        pnlLabel: `${soldOrCurrent === "Current" ? "POTENTIAL" : ""} ${
          isProfit ? "PROFIT" : "LOSS"
        }`,
        pnlUSD: showOrHidePnlAmount ? pnlUSD : "Hidden",
        pnlNative: showOrHidePnlAmount ? pnlNative : "Hidden",
        inviteLink,
        qrImage: "data:image/svg+xml;base64," + base64qr,
      },
      puppeteerArgs: { args: ["--no-sandbox"] },
    });

    res.contentType("image/png");
    res.status(200).send(image);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      message: "error",
      error: err,
    });
  }
};

function absolutify(
  html: string,
  baseUrl: string,
  attributes: string[] = [
    "href",
    "src",
    "srcset",
    "cite",
    "background",
    "action",
    "formaction",
    "icon",
    "manifest",
    "code",
    "codebase",
    "url",
  ]
): string {
  // Type definition for regex match groups
  interface MatchGroups {
    attribute: string;
    quote: string;
    path: string;
  }

  try {
    // Build the regex pattern with provided attributes
    const regExp = new RegExp(
      `(?<attribute>${attributes.join(
        "|"
      )})=(?<quote>['"])(?<path>.*?)\\k<quote>`,
      "gi"
    );

    return html.replace(regExp, (...args: any[]): string => {
      // Extract matched groups from the last argument
      const { attribute, quote, path } = args[args.length - 1] as MatchGroups;

      // Handle srcset attribute separately due to its special format
      if (attribute.toLowerCase() === "srcset") {
        try {
          const srcSetParts = path
            .split(",")
            .map((dirtyPart: string): string => {
              const part = dirtyPart.trim();
              const [urlPath, size = ""] = part.split(" ");

              try {
                const absoluteUrl = new URL(urlPath.trim(), baseUrl).toString();
                return `${absoluteUrl}${size ? ` ${size}` : ""}`;
              } catch (urlError) {
                console.error(`Invalid URL in srcset: ${urlPath}`, urlError);
                return part; // Return original part if URL parsing fails
              }
            });

          return `${attribute}=${quote}${srcSetParts.join(", ")}${quote}`;
        } catch (srcsetError) {
          console.error("Error processing srcset:", srcsetError);
          return `${attribute}=${quote}${path}${quote}`; // Return original if processing fails
        }
      }

      // Handle regular attributes
      try {
        const absoluteURL = new URL(path, baseUrl).href;
        return `${attribute}=${quote}${absoluteURL}${quote}`;
      } catch (urlError) {
        console.error(`Invalid URL: ${path}`, urlError);
        return `${attribute}=${quote}${path}${quote}`; // Return original if URL parsing fails
      }
    });
  } catch (error) {
    console.error("Error in absolutify:", error);
    return html; // Return original HTML if processing fails
  }
}

function absolutifyCSS(css: string, baseUrl: string): string {
  try {
    // Modified regex to better capture the URL path
    const cssUrlRegex = /url\((["']?)(.+?)\1\)/gi;

    return css.replace(
      cssUrlRegex,
      (fullMatch: string, quote: string, path: string): string => {
        // Remove any remaining quotes from the path
        const cleanPath = path.replace(/["']/g, "");

        try {
          const absoluteURL = new URL(cleanPath, baseUrl).href;
          return `url(${quote}${absoluteURL}${quote})`;
        } catch (urlError) {
          console.error(`Invalid URL: ${cleanPath}`, urlError);
          return fullMatch; // Return original if URL parsing fails
        }
      }
    );
  } catch (error) {
    console.error("Error in absolutifyCSS:", error);
    return css; // Return original CSS if processing fails
  }
}
