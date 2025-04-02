import React from "react";
import { IconType } from "react-icons";
import { FaFilm, FaMagic, FaTv, FaAmazon, FaFacebook, FaTwitter, FaGoogle, FaDropbox, FaSpotify, FaApple, FaWindows, FaGithub, FaInstagram } from "react-icons/fa";
import { SiHbo, SiParamountplus, SiCrunchyroll } from "react-icons/si"; // Changed SiParamountPlus to SiParamountplus
import { FaCcVisa, FaCcMastercard } from "react-icons/fa";

interface IconMap {
  [key: string]: IconType;
}

export const iconMap: IconMap = {
  netflix: FaFilm,
  disney: FaMagic,
  hulu: FaTv,
  amazon: FaAmazon,
  facebook: FaFacebook,
  twitter: FaTwitter,
  google: FaGoogle,
  dropbox: FaDropbox,
  spotify: FaSpotify,
  apple: FaApple,
  windows: FaWindows,
  github: FaGithub,
  instagram: FaInstagram,
  hbo: SiHbo,
  paramount: SiParamountplus, // Updated to match the import
  crunchyroll: SiCrunchyroll,
  visa: FaCcVisa,
  mastercard: FaCcMastercard,
};

export const getServiceIcon = (serviceName: string): IconType | null => {
  const normalizedService = serviceName.toLowerCase().replace(/\s+/g, "");
  return iconMap[normalizedService] || null;
};