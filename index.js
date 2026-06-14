require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const { exec } = require('child_process'); // <-- MUUTETTU: execFile -> exec
const { getJson } = require("serpapi");

const app = express()
const PORT = 3000
const API_KEY = process.env.API_KEY;
const DOWNLOADS_DIR = path.join(__dirname, "downloads")

if (!fs.existsSync(DOWNLOADS_DIR)) {
    fs.mkdirSync(DOWNLOADS_DIR)
}

app.use(express.json())
app.use(express.static(path.join(__dirname, "public")))
app.use("/downloads", express.static(DOWNLOADS_DIR))

app.get("/api/search", (req, res) => {
    const { q, count = 5 } = req.query

    if (!q) {
        return res.status(400).json({ error: "Query parameter 'q' is required" })
    }

    getJson({
        engine: "google_short_videos",
        q,
        api_key: API_KEY
    }, (json) => {
        const videos = (json.short_video_results || []).slice(0, parseInt(count))
        res.json({ videos })
    })
})

app.post("/api/download", (req, res) => {
    const { url, title } = req.body

    if (!url) {
        return res.status(400).json({ error: "URL is required" })
    }

    const safeName = (title || "video")
        .replace(/[^a-zA-Z0-9_-]/g, "_")
        .substring(0, 60)

    const outputTemplate = path.join(DOWNLOADS_DIR, `${safeName}.%(ext)s`)

    // KÄYTETÄÄN EXEC-FUNKTIOTA JA KOKO POLKUA Chromebookilla
    // Lisätty myös b-määrite, jotta ladataan paras video + ääni, jos ffmpeg on asennettu
    const command = `/usr/local/bin/yt-dlp -o "${outputTemplate}" --no-playlist --merge-output-format mp4 "${url}"`;

    console.log("Suoritetaan komento:", command);

    exec(command, { timeout: 120000 }, (error, stdout, stderr) => {
        if (error) {
            console.error("yt-dlp error:", stderr || error.message)
            return res.status(500).json({ error: "Failed to download video", details: stderr || error.message })
        }

        console.log("yt-dlp tuloste:", stdout);

        try {
            const files = fs.readdirSync(DOWNLOADS_DIR)
            const downloaded = files.find(f => f.startsWith(safeName))

            if (downloaded) {
                return res.json({
                    success: true, 
                    filename: downloaded,
                    path: `downloads/${downloaded}`
                })
            } else {
                return res.json({ success: true, message: "Download completed but file not found" })
            }
        } catch (fsError) {
            return res.status(500).json({ error: "Error reading downloads directory", details: fsError.message })
        }
    })
})

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`)
})