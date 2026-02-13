const express = require('express');
const ytdl = require('@distube/ytdl-core');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({ status: 'OK', message: 'Server is running' });
});

// Get video info
app.post('/api/video-info', async (req, res) => {
    try {
        const { url } = req.body;
        
        if (!url) {
            return res.status(400).json({ error: 'URL is required' });
        }

        if (!ytdl.validateURL(url)) {
            return res.status(400).json({ error: 'Invalid YouTube URL' });
        }

        console.log('Fetching info for:', url);
        const info = await ytdl.getInfo(url);
        
        // Get available formats
        const formats = info.formats
            .filter(f => f.hasVideo && f.hasAudio)
            .map(f => ({
                quality: f.qualityLabel || f.quality,
                format: f.container,
                itag: f.itag
            }));

        const videoData = {
            title: info.videoDetails.title,
            author: info.videoDetails.author.name,
            thumbnail: info.videoDetails.thumbnails[info.videoDetails.thumbnails.length - 1].url,
            duration: parseInt(info.videoDetails.lengthSeconds),
            formats: formats.slice(0, 5) // Limit to 5 formats
        };

        console.log('Video info fetched successfully');
        res.json(videoData);

    } catch (error) {
        console.error('Error fetching video info:', error.message);
        res.status(500).json({ 
            error: 'Failed to fetch video information',
            details: error.message 
        });
    }
});

// Stream download endpoint (downloads directly to user's device)
app.get('/api/download-stream', async (req, res) => {
    try {
        const { url, quality } = req.query;

        if (!url) {
            return res.status(400).send('URL is required');
        }

        if (!ytdl.validateURL(url)) {
            return res.status(400).send('Invalid YouTube URL');
        }

        console.log('Starting download for:', url, 'Quality:', quality);

        const info = await ytdl.getInfo(url);
        const title = info.videoDetails.title.replace(/[/\\?%*:|"<>]/g, '-');
        const sanitizedTitle = title.substring(0, 100); // Limit filename length

        // Set headers for download
        res.setHeader('Content-Disposition', `attachment; filename="${sanitizedTitle}.mp4"`);
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Accept-Ranges', 'bytes');

        // Determine quality
        let format = 'highest';
        if (quality && quality !== 'highest') {
            format = quality;
        }

        // Create video stream
        const videoStream = ytdl(url, {
            quality: format,
            filter: 'audioandvideo',
            requestOptions: {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
                }
            }
        });

        // Pipe to response
        videoStream.pipe(res);

        videoStream.on('error', (error) => {
            console.error('Stream error:', error.message);
            if (!res.headersSent) {
                res.status(500).send('Download failed');
            }
        });

        res.on('close', () => {
            console.log('Download completed or cancelled');
            videoStream.destroy();
        });

    } catch (error) {
        console.error('Download stream error:', error.message);
        if (!res.headersSent) {
            res.status(500).send('Failed to download video: ' + error.message);
        }
    }
});

// Serve frontend
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start server
app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Server running on port ${PORT}`);
    console.log(`📥 Video Downloader is LIVE!`);
});