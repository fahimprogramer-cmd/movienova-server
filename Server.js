const express = require('express');
const axios = require('axios');
const cheerio = require('cheerio');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;
app.use(cors());
app.use(express.json());

const SCRAPING_BASE_URL = 'https://goku.sx';

app.get('/api/search', async (req, res) => {
    const query = req.query.q;
    if (!query) return res.status(400).json({ error: 'Search query "q" is required.' });
    try {
        const searchUrl = `${SCRAPING_BASE_URL}/search?keyword=${encodeURIComponent(query)}`;
        const { data } = await axios.get(searchUrl);
        const $ = cheerio.load(data);
        const results = [];
        $('.film_list-wrap .flw-item').each((i, element) => {
            const title = $(element).find('.film-name a').text().trim();
            const year = $(element).find('.film-infor span:first-child').text().trim();
            const posterUrl = $(element).find('img').attr('data-src');
            const detailPath = $(element).find('.film-name a').attr('href');
            const streamId = detailPath?.split('/').pop().split('?')[0];
            if (title && posterUrl && streamId) results.push({ title, year, posterUrl, streamId });
        });
        res.json(results);
    } catch (error) { res.status(500).json({ error: 'Failed to fetch search results.' }); }
});

app.get('/api/stream/:streamId', async (req, res) => {
    const { streamId } = req.params;
    try {
        const detailPageUrl = `${SCRAPING_BASE_URL}/${streamId}`;
        const detailPageData = await axios.get(detailPageUrl);
        let $ = cheerio.load(detailPageData.data);
        const firstServerId = $('.server_line .server-item').first().attr('data-id');
        if (!firstServerId) throw new Error('Could not find a server ID.');
        const ajaxSourcesUrl = `${SCRAPING_BASE_URL}/ajax/v2/episode/sources/${firstServerId}`;
        const sourcesResponse = await axios.get(ajaxSourcesUrl, { headers: { 'X-Requested-With': 'XMLHttpRequest' } });
        const streamDataLink = sourcesResponse.data.link;
        if (!streamDataLink) throw new Error('Could not find stream link.');
        const finalStreamData = await axios.get(streamDataLink);
        const streamUrl = finalStreamData.data.sources[0]?.file;
        if (!streamUrl) throw new Error('Could not find playable file.');
        res.json({ streamUrl });
    } catch (error) { res.status(500).json({ error: 'Failed to retrieve the stream URL.' }); }
});

app.get('/proxy', async (req, res) => {
    const videoUrl = req.query.url;
    if (!videoUrl) return res.status(400).send('URL parameter is required');
    try {
        const response = await axios({
            method: 'get',
            url: decodeURIComponent(videoUrl),
            responseType: 'stream',
            headers: { 'Referer': `${SCRAPING_BASE_URL}/` }
        });
        res.header(response.headers);
        response.data.pipe(res);
    } catch (error) { res.status(500).send('Failed to proxy the video stream.'); }
});

app.listen(PORT, () => console.log(`Backend is running on port ${PORT}`));
