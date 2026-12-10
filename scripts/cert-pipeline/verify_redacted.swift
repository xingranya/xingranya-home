#!/usr/bin/env swift
// 脱敏成品二次离线核验脚本（macOS Vision + ImageIO）
// 用法：
//   swift scripts/cert-pipeline/verify_redacted.swift
//   swift scripts/cert-pipeline/verify_redacted.swift --base-dir tmp/cert-pipeline/_selftest
//   swift scripts/cert-pipeline/verify_redacted.swift --only certKey1

import Foundation
import CoreGraphics
import ImageIO
import Vision

struct NormalizedBox: Codable {
    let x: Double
    let y: Double
    let w: Double
    let h: Double
}

struct PiiHit: Codable {
    let type: String
    let lineNumber: Int
    let keywordLength: Int
    let box: NormalizedBox?
}

struct SuspiciousIdWarning: Codable {
    let type: String
    let length: Int
    let maskedHint: String
    let box: NormalizedBox?
}

struct CertVerifyResult: Codable {
    let certKey: String
    let file: String
    let status: String
    let decodeMethod: String
    let barcodeCount: Int
    let barcodeSymbologies: [String]
    let piiHitCount: Int
    let piiHits: [PiiHit]
    let suspiciousIdWarnings: [SuspiciousIdWarning]
    let warningCount: Int
    let ocrLineCount: Int
    let error: String?
}

struct VerifyReport: Codable {
    let generatedAt: String
    let baseDir: String
    let keywordsFileFound: Bool
    let keywordsLoaded: Int
    let total: Int
    let passedCount: Int
    let failedCount: Int
    let warningCount: Int
    let allPassed: Bool
    let results: [CertVerifyResult]
    let byCertKey: [String: CertVerifyResult]
}

struct KeywordEntry {
    let lineNumber: Int
    let rawLength: Int
    let normalized: String
}

struct OcrObservation {
    let text: String
    let normalized: String
    let box: NormalizedBox
}

func stderrPrint(_ message: String) {
    if let data = (message + "\n").data(using: .utf8) {
        FileHandle.standardError.write(data)
    }
}

func normalizeForMatch(_ input: String) -> String {
    // 统一全角转半角、小写，并去除空白与常见连接符，防止 OCR 插入空格导致漏检
    let transformed = input.applyingTransform(.fullwidthToHalfwidth, reverse: false) ?? input
    let lowered = transformed.lowercased()
    var scalars = String.UnicodeScalarView()
    for scalar in lowered.unicodeScalars {
        if CharacterSet.whitespacesAndNewlines.contains(scalar) {
            continue
        }
        scalars.append(scalar)
    }
    return String(scalars)
}

func loadKeywords(from fileURL: URL) -> (Bool, [KeywordEntry]) {
    guard FileManager.default.fileExists(atPath: fileURL.path) else {
        return (false, [])
    }
    guard let content = try? String(contentsOf: fileURL, encoding: .utf8) else {
        stderrPrint("[WARN] 无法读取敏感词文件：\(fileURL.path)")
        return (false, [])
    }
    var entries: [KeywordEntry] = []
    let lines = content.components(separatedBy: .newlines)
    for (idx, rawLine) in lines.enumerated() {
        let trimmed = rawLine.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty || trimmed.hasPrefix("#") {
            continue
        }
        let norm = normalizeForMatch(trimmed)
        if norm.isEmpty {
            continue
        }
        entries.append(KeywordEntry(lineNumber: idx + 1, rawLength: trimmed.count, normalized: norm))
    }
    return (true, entries)
}

func decodeImage(_ fileURL: URL) -> (CGImage?, String, String?) {
    // 首选 macOS ImageIO 原生解码（已实测支持 WebP）
    if let src = CGImageSourceCreateWithURL(fileURL as CFURL, nil),
       let img = CGImageSourceCreateImageAtIndex(src, 0, nil) {
        return (img, "imageio-native", nil)
    }

    // 兜底：经由本机 python3 Pillow 转临时 PNG 解码
    let tmpURL = FileManager.default.temporaryDirectory
        .appendingPathComponent("verify-fallback-\(UUID().uuidString).png")
    defer { try? FileManager.default.removeItem(at: tmpURL) }

    let proc = Process()
    proc.executableURL = URL(fileURLWithPath: "/usr/bin/env")
    proc.arguments = [
        "python3", "-c",
        "import sys; from PIL import Image; Image.open(sys.argv[1]).convert('RGB').save(sys.argv[2], 'PNG')",
        fileURL.path, tmpURL.path
    ]
    let errPipe = Pipe()
    proc.standardError = errPipe
    do {
        try proc.run()
        proc.waitUntilExit()
        if proc.terminationStatus == 0,
           let src = CGImageSourceCreateWithURL(tmpURL as CFURL, nil),
           let img = CGImageSourceCreateImageAtIndex(src, 0, nil) {
            return (img, "python-pil-fallback", nil)
        }
        let errText = String(data: errPipe.fileHandleForReading.readDataToEndOfFile(), encoding: .utf8) ?? ""
        return (nil, "failed", "WebP 解码失败：\(errText.trimmingCharacters(in: .whitespacesAndNewlines))")
    } catch {
        return (nil, "failed", "WebP 解码异常：\(error.localizedDescription)")
    }
}

func visionRectToTopLeft(_ rect: CGRect) -> NormalizedBox {
    let x = max(0.0, min(1.0, Double(rect.origin.x)))
    let y = max(0.0, min(1.0, Double(1.0 - rect.origin.y - rect.size.height)))
    let w = max(0.0, min(1.0 - x, Double(rect.size.width)))
    let h = max(0.0, min(1.0 - y, Double(rect.size.height)))
    return NormalizedBox(
        x: (x * 10000).rounded() / 10000,
        y: (y * 10000).rounded() / 10000,
        w: (w * 10000).rounded() / 10000,
        h: (h * 10000).rounded() / 10000
    )
}

func maskSuspiciousToken(_ token: String) -> String {
    let chars = Array(token)
    if chars.count <= 4 {
        return String(repeating: "*", count: chars.count)
    }
    let head = String(chars.prefix(2))
    let tail = String(chars.suffix(2))
    return "\(head)***\(tail) (len=\(chars.count))"
}

func findSuspiciousIds(in observations: [OcrObservation]) -> [SuspiciousIdWarning] {
    // 匹配可疑长串证书编号/学号/身份证号/核验码（绝不输出完整原文）
    let patterns: [(String, String)] = [
        ("long_digit_sequence", #"(?<![0-9])[0-9]{8,}(?![0-9])"#),
        ("prefixed_cert_code", #"(?i)\b(?:NO\.?|ID|CERT|SN|BH|JSJDS|TDB|CACC|EC)[-_:\s]?[A-Z0-9]{6,}\b"#),
        ("alnum_serial_code", #"(?<![A-Za-z0-9])[A-Z0-9]{2,6}[-_][A-Z0-9]{3,}(?:[-_][A-Z0-9]{2,})*(?![A-Za-z0-9])"#),
        ("mixed_long_code", #"(?<![A-Za-z0-9])(?=[A-Za-z0-9]{10,})(?=(?:.*[0-9]){5,})[A-Za-z0-9]{10,}(?![A-Za-z0-9])"#)
    ]

    var warnings: [SuspiciousIdWarning] = []
    var seen = Set<String>()

    for obs in observations {
        // 跳过已知安全防盗水印
        if obs.normalized.contains("xran.uk") {
            continue
        }
        let text = obs.text
        let nsText = text as NSString
        let fullRange = NSRange(location: 0, length: nsText.length)

        for (patternType, regexStr) in patterns {
            guard let regex = try? NSRegularExpression(pattern: regexStr, options: []) else {
                continue
            }
            let matches = regex.matches(in: text, options: [], range: fullRange)
            for match in matches {
                let matched = nsText.substring(with: match.range)
                // 排除纯日期样式（例如 20260715 若恰好8位且以 202x 开头则仍给提示，但排除 2025-2026 学年）
                if matched.range(of: #"^20[12][0-9][-_/]20[12][0-9]$"#, options: .regularExpression) != nil {
                    continue
                }
                // alnum_serial_code 至少含 4 位数字，减少英文词误报
                let digitCount = matched.unicodeScalars.filter { CharacterSet.decimalDigits.contains($0) }.count
                if digitCount < 4 {
                    continue
                }
                let dedupKey = "\(patternType)|\(matched.count)|\(obs.box.x)|\(obs.box.y)"
                if seen.contains(dedupKey) {
                    continue
                }
                seen.insert(dedupKey)
                warnings.append(
                    SuspiciousIdWarning(
                        type: patternType,
                        length: matched.count,
                        maskedHint: maskSuspiciousToken(matched),
                        box: obs.box
                    )
                )
            }
        }
    }
    return warnings
}

func verifySingleCert(certKey: String, fileURL: URL, keywords: [KeywordEntry]) -> CertVerifyResult {
    let (maybeImg, decodeMethod, decodeError) = decodeImage(fileURL)
    guard let cgImage = maybeImg else {
        return CertVerifyResult(
            certKey: certKey,
            file: fileURL.lastPathComponent,
            status: "fail",
            decodeMethod: decodeMethod,
            barcodeCount: 0,
            barcodeSymbologies: [],
            piiHitCount: 0,
            piiHits: [],
            suspiciousIdWarnings: [],
            warningCount: 0,
            ocrLineCount: 0,
            error: decodeError ?? "图像解码失败"
        )
    }

    let textReq = VNRecognizeTextRequest()
    textReq.recognitionLevel = .accurate
    textReq.recognitionLanguages = ["zh-Hans", "zh-Hant", "en-US"]
    textReq.usesLanguageCorrection = true

    let barcodeReq = VNDetectBarcodesRequest()

    let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
    do {
        try handler.perform([textReq, barcodeReq])
    } catch {
        return CertVerifyResult(
            certKey: certKey,
            file: fileURL.lastPathComponent,
            status: "fail",
            decodeMethod: decodeMethod,
            barcodeCount: 0,
            barcodeSymbologies: [],
            piiHitCount: 0,
            piiHits: [],
            suspiciousIdWarnings: [],
            warningCount: 0,
            ocrLineCount: 0,
            error: "Vision 分析失败：\(error.localizedDescription)"
        )
    }

    let barcodeObs = barcodeReq.results ?? []
    let symbologies = barcodeObs.map { $0.symbology.rawValue }

    let textObs = textReq.results ?? []
    var observations: [OcrObservation] = []
    for item in textObs {
        guard let candidate = item.topCandidates(1).first else { continue }
        let str = candidate.string
        let norm = normalizeForMatch(str)
        if !norm.isEmpty {
            observations.append(
                OcrObservation(
                    text: str,
                    normalized: norm,
                    box: visionRectToTopLeft(item.boundingBox)
                )
            )
        }
    }

    // 拼接整图规范化文本，防止敏感词跨 OCR 行或被拆字逃逸
    let fullNormalized = observations.map { $0.normalized }.joined()

    var piiHits: [PiiHit] = []
    for kw in keywords {
        var matchedBox: NormalizedBox? = nil
        var hit = false
        for obs in observations {
            if obs.normalized.contains(kw.normalized) {
                hit = true
                matchedBox = obs.box
                break
            }
        }
        if !hit && fullNormalized.contains(kw.normalized) {
            hit = true
        }
        if hit {
            piiHits.append(
                PiiHit(
                    type: "pii_keyword",
                    lineNumber: kw.lineNumber,
                    keywordLength: kw.rawLength,
                    box: matchedBox
                )
            )
        }
    }

    let warnings = findSuspiciousIds(in: observations)
    let passed = barcodeObs.isEmpty && piiHits.isEmpty

    return CertVerifyResult(
        certKey: certKey,
        file: fileURL.lastPathComponent,
        status: passed ? "pass" : "fail",
        decodeMethod: decodeMethod,
        barcodeCount: barcodeObs.count,
        barcodeSymbologies: symbologies,
        piiHitCount: piiHits.count,
        piiHits: piiHits,
        suspiciousIdWarnings: warnings,
        warningCount: warnings.count,
        ocrLineCount: observations.count,
        error: nil
    )
}

func extractCertKey(from filename: String) -> String? {
    let prefix = "cert-"
    let suffix = "-full.webp"
    guard filename.hasPrefix(prefix), filename.hasSuffix(suffix) else { return nil }
    let start = filename.index(filename.startIndex, offsetBy: prefix.count)
    let end = filename.index(filename.endIndex, offsetBy: -suffix.count)
    guard start < end else { return nil }
    return String(filename[start..<end])
}

// 解析命令行参数
let args = Array(CommandLine.arguments.dropFirst())
let cwdURL = URL(fileURLWithPath: FileManager.default.currentDirectoryPath, isDirectory: true)
var baseDirPath = "tmp/cert-pipeline"
var onlyKeys = Set<String>()

var i = 0
while i < args.count {
    let arg = args[i]
    if arg == "--base-dir", i + 1 < args.count {
        baseDirPath = args[i + 1]
        i += 2
    } else if arg == "--only", i + 1 < args.count {
        for part in args[i + 1].split(separator: ",") {
            let trimmed = part.trimmingCharacters(in: .whitespacesAndNewlines)
            if !trimmed.isEmpty { onlyKeys.insert(trimmed) }
        }
        i += 2
    } else if arg == "--help" || arg == "-h" {
        print("用法：swift scripts/cert-pipeline/verify_redacted.swift [--base-dir <dir>] [--only <certKey>]")
        exit(0)
    } else {
        stderrPrint("[ERROR] 未知参数：\(arg)")
        exit(2)
    }
}

let baseDirURL: URL
if baseDirPath.hasPrefix("/") {
    baseDirURL = URL(fileURLWithPath: baseDirPath, isDirectory: true)
} else {
    baseDirURL = cwdURL.appendingPathComponent(baseDirPath, isDirectory: true).standardized
}

let distDirURL = baseDirURL.appendingPathComponent("dist", isDirectory: true)
let keywordsURL = baseDirURL.appendingPathComponent("pii-keywords.local.txt", isDirectory: false)
let reportURL = distDirURL.appendingPathComponent("verify-report.json", isDirectory: false)

guard FileManager.default.fileExists(atPath: distDirURL.path) else {
    stderrPrint("[ERROR] 未找到成品目录：\(distDirURL.path)")
    exit(1)
}

let (keywordsFound, keywords) = loadKeywords(from: keywordsURL)
if !keywordsFound {
    stderrPrint("[WARN] 未找到敏感词清单：\(keywordsURL.path)（将仅检查条码/二维码与可疑编号）")
} else {
    print("[verify] 已加载敏感词规则数：\(keywords.count)（日志与报告均不回显原文）")
}

let allFiles = (try? FileManager.default.contentsOfDirectory(
    at: distDirURL,
    includingPropertiesForKeys: nil,
    options: [.skipsHiddenFiles]
)) ?? []

var targets: [(String, URL)] = []
for url in allFiles {
    if let key = extractCertKey(from: url.lastPathComponent) {
        if onlyKeys.isEmpty || onlyKeys.contains(key) {
            targets.append((key, url))
        }
    }
}
targets.sort { $0.0 < $1.0 }

if targets.isEmpty {
    stderrPrint("[ERROR] 在 \(distDirURL.path) 下未找到任何 cert-*-full.webp 文件。")
    exit(1)
}

print("[verify] 待核验脱敏成品数：\(targets.count)")

var results: [CertVerifyResult] = []
var byCertKey: [String: CertVerifyResult] = [:]

for (idx, item) in targets.enumerated() {
    let (certKey, fileURL) = item
    let res = verifySingleCert(certKey: certKey, fileURL: fileURL, keywords: keywords)
    results.append(res)
    byCertKey[certKey] = res

    let badge = res.status == "pass" ? "PASS" : "FAIL"
    print(
        "  [\(idx + 1)/\(targets.count)] [\(badge)] \(certKey) " +
        "(decode=\(res.decodeMethod), barcodes=\(res.barcodeCount), " +
        "piiHits=\(res.piiHitCount), idWarnings=\(res.warningCount), ocrLines=\(res.ocrLineCount))"
    )
    if let err = res.error {
        stderrPrint("    -> 错误：\(err)")
    }
    if res.piiHitCount > 0 {
        let hitLines = res.piiHits.map { "L\($0.lineNumber)" }.joined(separator: ",")
        stderrPrint("    -> 敏感词命中（已隐藏原文）：pii-keywords.local.txt 行号 \(hitLines)")
    }
    if res.barcodeCount > 0 {
        stderrPrint("    -> 检出未清除条码/二维码：\(res.barcodeSymbologies.joined(separator: ", "))")
    }
    if res.warningCount > 0 {
        let hints = res.suspiciousIdWarnings.map { "\($0.type):\($0.maskedHint)" }.joined(separator: "; ")
        print("    -> [提示] 检测到可疑编号形态（请人工确认）：\(hints)")
    }
}

let passedCount = results.filter { $0.status == "pass" }.count
let failedCount = results.count - passedCount
let totalWarnings = results.reduce(0) { $0 + $1.warningCount }

let isoFormatter = ISO8601DateFormatter()
let report = VerifyReport(
    generatedAt: isoFormatter.string(from: Date()),
    baseDir: baseDirURL.path,
    keywordsFileFound: keywordsFound,
    keywordsLoaded: keywords.count,
    total: results.count,
    passedCount: passedCount,
    failedCount: failedCount,
    warningCount: totalWarnings,
    allPassed: failedCount == 0,
    results: results,
    byCertKey: byCertKey
)

let encoder = JSONEncoder()
encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
do {
    let jsonData = try encoder.encode(report)
    try jsonData.write(to: reportURL, options: .atomic)
    print("[verify] 核验报告已写入：\(reportURL.path)")
} catch {
    stderrPrint("[ERROR] 写入核验报告失败：\(error.localizedDescription)")
    exit(1)
}

if failedCount > 0 {
    stderrPrint("[verify] 核验未通过：共 \(failedCount)/\(results.count) 张证书存在隐私残留或解码失败！")
    exit(1)
}

print("[verify] 全部 \(results.count) 张证书通过二次 OCR 与条码零残留核验！")
exit(0)
