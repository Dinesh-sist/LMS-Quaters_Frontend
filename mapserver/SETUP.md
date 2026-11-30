# MapServer and MapCache setup

Quarter polygons are served as MapCache tiles. The PNG cache is local data and is not stored in Git, so every development PC needs its own cache or a separately copied cache.

## Prerequisites

- MS4W with Apache, MapServer CGI, and MapCache installed.
- The MSSQL MapServer plugin at `C:\ms4w\msplugins\mssql\msplugin_mssql2008.dll`.
- The `LMSQuartersNew` database and `Estate_Quarters.Shape` data available to MapServer. The mapfile currently uses integrated SQL Server authentication, so the Windows account running Apache must be able to read that database.
- This project checked out at `D:\NTCPWC-GIS-App\lms`. If it is in another folder, update the absolute paths in `httpd_lms.conf` and `mapcache.xml` before installing them.

## Install the project configuration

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

## Verify MapServer and MapCache

The WMS endpoint should return XML capabilities:

```text
http://localhost/lms?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetCapabilities
```

Then check that `D:\NTCPWC-GIS-App\lms\tiles\quarters\GM21` exists and contains PNGs. If the cache is empty, seed it after MapServer responds successfully:

```powershell
Set-Location D:\NTCPWC-GIS-App\lms\LMS-Quaters_Frontend\mapserver
.\refresh_tiles.bat
```

In the browser Network panel, MapCache tile requests under `/mapcache/wmts/` should return status 200 with PNG image responses. If they fail, check the Apache error log and confirm the active MapCache XML `<base>` points at the actual `tiles` directory.
