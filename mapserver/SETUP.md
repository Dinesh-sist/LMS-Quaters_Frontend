# Quarter map tiles

The app's backend serves the pre-rendered quarter PNG tiles at `/map-tiles/...`. Client PCs only need the web app and backend; they do not need MS4W, MapServer, or MapCache installed. The PNG cache is data and is not stored in Git. Deploy one copy of `tiles/quarters/GM21` to the machine running the backend.

By default, the backend looks for `tiles/quarters/GM21` beside the two project folders, at `D:\NTCPWC-GIS-App\lms\tiles\quarters\GM21`. If the cache is stored elsewhere on the backend host, set `MAP_TILES_DIR` to the full path of the `GM21` directory before starting the backend. For example:

```powershell
$env:MAP_TILES_DIR = "E:\LMS-data\tiles\quarters\GM21"
npm run dev
```

The cache currently contains about 65,000 PNG files (roughly 80 MB). Copy it to the backend host during deployment or include it in the team's approved shared data storage. Do not commit the cache into Git.

MapServer and MapCache are still needed on a GIS maintenance machine when quarter geometry/status changes require generating or refreshing these PNGs. They are not needed on each developer/client PC to display the map.

## Tile generation prerequisites (GIS maintenance machine only)

- MS4W with Apache, MapServer CGI, and MapCache installed.
- The MSSQL MapServer plugin at `C:\ms4w\msplugins\mssql\msplugin_mssql2008.dll`.
- The `LMSQuartersNew` database and `Estate_Quarters.Shape` data available to MapServer. The mapfile currently uses integrated SQL Server authentication, so the Windows account running Apache must be able to read that database.
- This project checked out at `D:\NTCPWC-GIS-App\lms`. If it is in another folder, update the absolute paths in `httpd_lms.conf` and `mapcache.xml` before installing them.

## Configure MapServer and MapCache for tile generation

Open an Administrator PowerShell in `LMS-Quaters_Frontend\mapserver` and copy the tracked configuration files into MS4W:

```powershell
Copy-Item .\httpd_lms.conf C:\ms4w\httpd.d\httpd_lms.conf -Force
Copy-Item .\mapcache.xml C:\ms4w\apps\mapcache\mapcache.xml -Force
```

MS4W's global configuration is `C:\ms4w\ms4w.conf` (selected by `MAPSERVER_CONFIG_FILE` in Apache). Confirm it has an MSSQL `PLUGINS` entry pointing to the plugin DLL above. The repository's `mapserver.conf` contains the plugin entry as a reference; do not overwrite `ms4w.conf` with it because the MS4W file also contains other settings.

Restart Apache:

```powershell
Set-Location C:\ms4w
.\apache-restart.bat
```

## Generate or refresh the tile cache

The WMS endpoint should return XML capabilities:

```text
http://localhost/lms?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetCapabilities
```

Then check that `D:\NTCPWC-GIS-App\lms\tiles\quarters\GM21` exists and contains PNGs.

Quarter status changes refresh affected MapCache tiles automatically through the SQL Server trigger and backend worker. Install the trigger once:

```powershell
Set-Location D:\NTCPWC-GIS-App\lms\LMS-Quarters_Backend
npm run install:quarter-trigger
npm start
```

The backend worker reads pending changes from `LMS_TileRefreshOutbox` and reseeds only affected buildings. Do not start a separate tile-watcher process.

Once the cache is on the backend host, requests to `/map-tiles/<z>/<y>/<x>.png` should return status 200 with PNG image responses. For example, open the admin map and check `map-tiles` requests in the browser Network panel. If they return 404, check that the requested PNG exists under `MAP_TILES_DIR` using the MapCache directory layout, and confirm the backend process can read it.
