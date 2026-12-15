using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using CUE4Parse.Compression;
using CUE4Parse.FileProvider;
using CUE4Parse.MappingsProvider;
using CUE4Parse.MappingsProvider.Usmap;
using CUE4Parse.UE4.Assets.Exports;
using CUE4Parse.UE4.Assets.Exports.Engine;
using CUE4Parse.UE4.Assets.Exports.Texture;
using CUE4Parse.UE4.Localization;
using CUE4Parse.UE4.Versions;
using CUE4Parse_Conversion.Options;
using CUE4Parse_Conversion.Textures;
using Newtonsoft.Json;
using SixLabors.ImageSharp;
using SixLabors.ImageSharp.Formats.Webp;
using SixLabors.ImageSharp.PixelFormats;
using SixLabors.ImageSharp.Processing;

var paksDir = args.Length > 0 ? args[0] : "/paks";
var outDir = args.Length > 1 ? args[1] : "/out";
var rawDir = Path.Combine(outDir, "raw");
var iconsDir = Path.Combine(outDir, "icons");
var mapsDir = Path.Combine(outDir, "maps");
var cacheDir = Path.Combine(outDir, ".cache");

Directory.CreateDirectory(rawDir);
Directory.CreateDirectory(iconsDir);
Directory.CreateDirectory(mapsDir);
Directory.CreateDirectory(cacheDir);

Console.WriteLine($"[pal-extractor] paks={paksDir}, out={outDir}");

var oodlePath = Path.Combine(cacheDir, OodleHelper.OODLE_NAME_CURRENT);
if (!File.Exists(oodlePath))
{
    Console.WriteLine($"[pal-extractor] Downloading Oodle library to {oodlePath}...");
    await OodleHelper.DownloadOodleDllAsync(ref oodlePath);
}
OodleHelper.Initialize(oodlePath);

var versions = new VersionContainer(EGame.GAME_UE5_1);
using var provider = new DefaultFileProvider(paksDir, SearchOption.TopDirectoryOnly, versions, StringComparer.OrdinalIgnoreCase);
var usmapPath = Path.Combine(cacheDir, "Mappings.usmap");
if (File.Exists(usmapPath))
{
    Console.WriteLine($"[pal-extractor] Loading mappings from {usmapPath}...");
    provider.MappingsContainer = new FileUsmapTypeMappingsProvider(usmapPath);
}
provider.Initialize();
provider.Mount();

Console.WriteLine($"[pal-extractor] Mounted {provider.Files.Count} files.");

void DumpDataTable(string keyword, string outFileName)
{
    var match = provider.Files.Keys
        .Where(k => k.EndsWith(".uasset", StringComparison.OrdinalIgnoreCase))
        .FirstOrDefault(k => k.EndsWith($"/{keyword}.uasset", StringComparison.OrdinalIgnoreCase)
                          || k.Contains(keyword, StringComparison.OrdinalIgnoreCase));

    if (match == null)
    {
        Console.Error.WriteLine($"[pal-extractor] WARN: DataTable not found for {keyword}");
        return;
    }

    Console.WriteLine($"[pal-extractor] Loading {match}...");
    var pkg = provider.LoadPackage(match);
    var dt = pkg.GetExports().OfType<UDataTable>().FirstOrDefault();
    if (dt == null)
    {
        Console.Error.WriteLine($"[pal-extractor] WARN: No UDataTable export in {match}");
        return;
    }

    var json = JsonConvert.SerializeObject(dt.RowMap, Formatting.Indented);
    File.WriteAllText(Path.Combine(rawDir, outFileName), json);
    Console.WriteLine($"[pal-extractor] Wrote {outFileName} ({dt.RowMap.Count} rows)");
}

DumpDataTable("DT_PalMonsterParameter", "DT_PalMonsterParameter.json");
DumpDataTable("DT_PalCombiUnique", "DT_PalCombiUnique.json");
DumpDataTable("L10N/ko/Pal/DataTable/Text/DT_PalNameText_Common", "DT_PalNameText_ko.json");
DumpDataTable("L10N/en/Pal/DataTable/Text/DT_PalNameText_Common", "DT_PalNameText_en.json");
DumpDataTable("Pal/Content/Pal/DataTable/Text/DT_PalNameText_Common", "DT_PalNameText_default.json");
DumpDataTable("DT_PassiveSkill_Main", "DT_PassiveSkill_Main.json");
DumpDataTable("L10N/ko/Pal/DataTable/Text/DT_SkillNameText_Common", "DT_SkillNameText_ko.json");
DumpDataTable("L10N/ko/Pal/DataTable/Text/DT_SkillDescText_Common", "DT_SkillDescText_ko.json");
DumpDataTable("L10N/en/Pal/DataTable/Text/DT_SkillNameText_Common", "DT_SkillNameText_en.json");
DumpDataTable("Pal/Content/Pal/DataTable/UI/DT_PaldexDistributionData", "DT_PaldexDistributionData.json");
DumpDataTable("Pal/Content/Pal/DataTable/UI/DT_BossSpawnerLoactionData", "DT_BossSpawnerLocationData.json");
DumpDataTable("Pal/Content/Pal/DataTable/WorldMapUIData/DT_WorldMapUIData", "DT_WorldMapUIData.json");
DumpDataTable("Pal/Content/Pal/DataTable/Spawner/DT_PalWildSpawner", "DT_PalWildSpawner.json");
DumpDataTable("Pal/Content/Pal/DataTable/Spawner/DT_PalSpawnerPlacement", "DT_PalSpawnerPlacement.json");
DumpDataTable("L10N/ko/Pal/DataTable/Text/DT_PalLongDescriptionText", "DT_PalLongDescriptionText_ko.json");
DumpDataTable("L10N/ko/Pal/DataTable/Text/DT_PalFirstActivatedInfoText", "DT_PalFirstActivatedInfoText_ko.json");
DumpDataTable("L10N/ko/Pal/DataTable/Text/DT_ItemNameText_Common", "DT_ItemNameText_ko.json");
DumpDataTable("L10N/ko/Pal/DataTable/Text/DT_MapObjectNameText_Common", "DT_MapObjectNameText_ko.json");
DumpDataTable("L10N/ko/Pal/DataTable/Text/DT_UI_Common_Text_Common", "DT_UI_Common_Text_ko.json");

void ExportMapTexture(string keyword, string outFileName, int targetSize)
{
    var match = provider.Files.Keys
        .Where(k => k.EndsWith(".uasset", StringComparison.OrdinalIgnoreCase))
        .FirstOrDefault(k => k.EndsWith($"/{keyword}.uasset", StringComparison.OrdinalIgnoreCase)
                          || k.Contains(keyword, StringComparison.OrdinalIgnoreCase));
    if (match == null)
    {
        Console.Error.WriteLine($"[pal-extractor] WARN: Map texture not found for {keyword}");
        return;
    }
    try
    {
        var pkg = provider.LoadPackage(match);
        var tex = pkg.GetExports().OfType<UTexture2D>().FirstOrDefault();
        var decoded = tex?.Decode(new ExportOptions());
        if (decoded == null)
        {
            Console.Error.WriteLine($"[pal-extractor] WARN: Failed to decode map texture {match}");
            return;
        }
        using Image img = decoded.PixelFormat == EPixelFormat.PF_B8G8R8A8
            ? Image.LoadPixelData<Bgra32>(decoded.Data, decoded.Width, decoded.Height)
            : Image.LoadPixelData<Rgba32>(decoded.Data, decoded.Width, decoded.Height);
        img.Mutate(ctx => ctx.Resize(targetSize, targetSize));
        img.Save(Path.Combine(mapsDir, outFileName), new WebpEncoder { Quality = 84 });
        Console.WriteLine($"[pal-extractor] Wrote {outFileName} ({targetSize}x{targetSize} from {decoded.Width}x{decoded.Height})");
    }
    catch (Exception ex)
    {
        Console.Error.WriteLine($"[pal-extractor] WARN: Map texture export failed ({match}): {ex.Message}");
    }
}

ExportMapTexture("Texture/UI/Map/T_WorldMap", "world-map.webp", 1280);
ExportMapTexture("Texture/UI/Map/T_TreeMap", "tree-map.webp", 1024);

var skipIcons = args.Contains("--skip-icons", StringComparer.OrdinalIgnoreCase);
if (skipIcons)
{
    Console.WriteLine("[pal-extractor] --skip-icons set; skipping WebP icon export.");
    return;
}

var iconKeys = provider.Files.Keys
    .Where(k => k.Contains("/Texture/PalIcon/Normal/", StringComparison.OrdinalIgnoreCase)
             && k.EndsWith("_icon_normal.uasset", StringComparison.OrdinalIgnoreCase))
    .OrderBy(k => k, StringComparer.OrdinalIgnoreCase)
    .ToList();

Console.WriteLine($"[pal-extractor] Exporting {iconKeys.Count} Pal portrait icons (96x96 WebP)...");
int exportedIcons = 0;
int failedIcons = 0;
var iconManifest = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

foreach (var key in iconKeys)
{
    try
    {
        var pkg = provider.LoadPackage(key);
        var tex = pkg.GetExports().OfType<UTexture2D>().FirstOrDefault();
        if (tex == null)
        {
            failedIcons++;
            continue;
        }
        var decoded = tex.Decode(new ExportOptions());
        if (decoded == null)
        {
            failedIcons++;
            continue;
        }

        using Image img = decoded.PixelFormat == EPixelFormat.PF_B8G8R8A8
            ? Image.LoadPixelData<Bgra32>(decoded.Data, decoded.Width, decoded.Height)
            : Image.LoadPixelData<Rgba32>(decoded.Data, decoded.Width, decoded.Height);
        img.Mutate(ctx => ctx.Resize(96, 96));

        var fileStem = Path.GetFileNameWithoutExtension(key);
        var outName = $"{fileStem}.webp";
        img.Save(Path.Combine(iconsDir, outName), new WebpEncoder { Quality = 85 });
        iconManifest[fileStem] = outName;
        exportedIcons++;
    }
    catch (Exception ex)
    {
        failedIcons++;
        if (failedIcons <= 5)
        {
            Console.Error.WriteLine($"[pal-extractor] Icon decode failed ({key}): {ex.Message}");
        }
    }
}

File.WriteAllText(
    Path.Combine(rawDir, "icons_manifest.json"),
    JsonConvert.SerializeObject(iconManifest, Formatting.Indented)
);
Console.WriteLine($"[pal-extractor] Done! Icons exported={exportedIcons}, failed={failedIcons}");
