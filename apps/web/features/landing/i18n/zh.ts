import type { LandingDict } from "./types";
export function createZhDict(_allowSignup: boolean): LandingDict {
  return {
    header: {
      cta: "进入奇觅",
      dashboard: "进入奇觅",
      navigation: "主导航",
      openMenu: "打开导航菜单",
      closeMenu: "关闭导航菜单",
    },

    footer: {
      tagline: "儿童 AI 学习与创造平台",
      cta: "进入奇觅",
      copyright: "© {year} Chimii",
      groups: {
        product: {
          label: "Chimii",
          links: [
            {
              label: "关于奇觅",
              href: "/about",
            },
            {
              label: "下载桌面版",
              href: "/download",
            },
          ],
        },
      },
    },
    about: {
      title: "关于奇觅",
      paragraphs: [
        "孩子可以在奇觅拆解汉字、搭建积木、探索电路。AI 帮孩子把想法变成可以动手试一试的作品。",
        "家长可以选择适合孩子的应用，管理儿童模式，陪孩子回顾练习和作品。",
      ],
      cta: "进入奇觅",
    },
    download: {
      hero: {
        macArm64: {
          title: "Chimii for macOS",
          sub: "Apple Silicon",
          primary: "下载 (.dmg)",
          altZip: "或下载 .zip",
        },
        macIntel: {
          title: "Chimii for macOS",
          sub: "Intel",
          primary: "下载 (.dmg)",
          altZip: "或下载 .zip",
        },
        winX64: {
          title: "Chimii for Windows",
          sub: "Windows x64",
          primary: "下载 (.exe)",
        },
        winArm64: {
          title: "Chimii for Windows",
          sub: "Windows ARM64",
          primary: "下载 (.exe)",
        },
        linux: {
          title: "Chimii for Linux",
          sub: "Linux",
          primary: "下载 AppImage",
          altFormats: "或 .deb / .rpm",
        },
        unknown: {
          title: "选择你的平台",
          sub: "下方是所有支持的安装包。",
        },
        safariMacHint: "在 Intel Mac 上?请在下方选择 Intel 版本。",
        archFallbackHint: "架构不对?下方是所有可选格式。",
      },
      allPlatforms: {
        title: "所有平台",
        macArm64Label: "macOS · Apple Silicon",
        macX64Label: "macOS · Intel",
        winX64Label: "Windows · x64",
        winArm64Label: "Windows · ARM64",
        linuxX64Label: "Linux · x64",
        linuxArm64Label: "Linux · ARM64",
        formatDmg: ".dmg",
        formatZip: ".zip",
        formatExe: ".exe",
        formatAppImage: ".AppImage",
        formatDeb: ".deb",
        formatRpm: ".rpm",
        unavailable: "暂不可用",
        unsignedMacWarning:
          "macOS 安装包未经 Apple Developer ID 签名或公证。首次打开可能被系统拦截；请仅从本站或官方 GitHub Release 下载。",
      },
      footer: {
        releaseNotes: "v{version} 更新内容",
        allReleases: "查看所有版本",
        currentVersion: "当前版本:{version}",
        versionUnavailable: "版本获取失败——请前往 GitHub 查看",
        sourceUnavailable: "版本服务暂时不可用——请前往 GitHub 查看",
        noRelease: "安装包尚未发布——请稍后再来",
        incompleteRelease: "部分平台安装包仍在发布中",
      },
    },
  };
}
