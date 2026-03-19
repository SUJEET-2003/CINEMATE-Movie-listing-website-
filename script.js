// --- TMDB API Configuration ---
const API_KEY = '5abc60bcf341d6156a0a44d78b38ba7c';
const BASE_URL = 'https://api.themoviedb.org/3';
const IMG_URL = 'https://image.tmdb.org/t/p/w500';

// Global state tracking
const GENRE_MAP = {
    28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime",
    99: "Documentary", 18: "Drama", 10751: "Family", 14: "Fantasy", 36: "History",
    27: "Horror", 10402: "Music", 9648: "Mystery", 10749: "Romance", 878: "Sci-Fi",
    10770: "TV Movie", 53: "Thriller", 10752: "War", 37: "Western",
    10759: "Action/Adv", 10762: "Kids", 10763: "News", 10764: "Reality",
    10765: "Sci-Fi/Fantasy", 10766: "Soap", 10767: "Talk", 10768: "War & Politics"
};
let allFetchedMoviesCache = {}; // id -> movie obj for quick retrieval
let userRatings = getSavedRatings();

function getSavedRatings() {
    try {
        const saved = localStorage.getItem('cinemateRatings');
        return saved ? JSON.parse(saved) : {};
    } catch (e) {
        return {};
    }
}

function saveRating(movieId, rating) {
    try {
        userRatings[movieId] = rating;
        localStorage.setItem('cinemateRatings', JSON.stringify(userRatings));
    } catch (e) { }
}

// --- DOM Elements ---
const mainScrollView = document.getElementById('mainScrollView');
const rowsContainer = document.getElementById('rowsContainer');
const searchResultsView = document.getElementById('searchResultsView');
const searchResultsTitle = document.getElementById('searchResultsTitle');
const homeHeroSection = document.getElementById('homeHeroSection');
const searchGrid = document.getElementById('searchGrid');
const searchInput = document.getElementById('searchInput');

const heroView = document.getElementById('heroView');
const backBtn = document.getElementById('backBtn');
const heroScrollRateBtn = document.getElementById('heroScrollRateBtn');
const trailerModal = document.getElementById('trailerModal');
const closeTrailerBtn = document.getElementById('closeTrailerBtn');
const trailerBackdrop = document.querySelector('.trailer-backdrop');
const trailerVideo = document.getElementById('trailerVideo');

// Hotbar Elements
const topHotbar = document.getElementById('topHotbar');
const genreFilter = document.getElementById('genreFilter');
const yearFilter = document.getElementById('yearFilter');

// Grid Items
const heroGridCol1 = document.getElementById('heroGridCol1');
const heroGridCol2 = document.getElementById('heroGridCol2');
const heroGridCol3 = document.getElementById('heroGridCol3');


// --- Multi-Row Definitions ---
const HOME_ROWS = [
    { title: 'Top Rated Movies', endpoint: '/movie/top_rated', type: 'movie' },
    { title: 'Latest Release Movies', endpoint: '/movie/now_playing', type: 'movie' },
    { title: 'Upcoming Movies', endpoint: '/movie/upcoming', type: 'movie' },
    { title: 'Top Rated Series', endpoint: '/tv/top_rated', type: 'tv' },
    { title: 'Latest Release Series', endpoint: '/tv/on_the_air', type: 'tv' }
];

const TV_ROWS = [
    { title: 'Popular Series', endpoint: '/tv/popular', type: 'tv' },
    { title: 'Top Rated Series', endpoint: '/tv/top_rated', type: 'tv' },
    { title: 'Airing Today', endpoint: '/tv/airing_today', type: 'tv' }
];

const MOVIES_ROWS = [
    { title: 'Popular Movies', endpoint: '/movie/popular', type: 'movie' },
    { title: 'Top Rated Movies', endpoint: '/movie/top_rated', type: 'movie' },
    { title: 'Now Playing', endpoint: '/movie/now_playing', type: 'movie' }
];

const ANIME_ROWS = [
    { title: 'Top Anime Series', endpoint: '/discover/tv', params: '&with_genres=16&with_original_language=ja&sort_by=vote_average.desc&vote_count.gte=100', type: 'tv' },
    { title: 'Trending Anime', endpoint: '/discover/tv', params: '&with_genres=16&with_original_language=ja&sort_by=popularity.desc', type: 'tv' }
];

// --- Core API Features ---
async function fetchEndpointData(endpoint, params = '', explicitType = 'movie') {
    try {
        const url = `${BASE_URL}${endpoint}?api_key=${API_KEY}&language=en-US${params}`;
        const res = await fetch(url);
        const data = await res.json();
        return mapTMDBData(data.results.slice(0, 10), explicitType); // Enforced generic top 10 limit
    } catch (err) {
        console.error("Error fetching chunk:", err);
        return [];
    }
}

async function fetchMovieCredits(id, type = 'movie') {
    try {
        const res = await fetch(`${BASE_URL}/${type}/${id}/credits?api_key=${API_KEY}`);
        const data = await res.json();
        return data.cast.slice(0, 3).map(c => c.name).join(', ');
    } catch {
        return "Cast not available";
    }
}

function mapTMDBData(apiResults, fallbackType = 'movie') {
    return apiResults.map(m => {
        const mType = m.media_type || fallbackType;
        const title = mType === 'tv' ? m.name : m.title;
        const date = mType === 'tv' ? m.first_air_date : m.release_date;

        const mapped = {
            id: m.id,
            type: mType,
            title: title || 'Unknown',
            year: date ? date.split('-')[0] : 'N/A',
            rating: m.vote_average ? (m.vote_average / 2).toFixed(1) : '0.0',
            votes: m.vote_count || 0,
            poster: m.poster_path ? IMG_URL + m.poster_path : null, // keep null to filter out broken posters
            description: m.overview || 'No synopsis available.',
            genre_ids: m.genre_ids || []
        };

        allFetchedMoviesCache[mapped.id] = mapped;
        return mapped;
    });
}

// --- Multi-Row Generation & Rendering ---
async function loadView(rowsConfigList, isHome = false) {
    if (isHome) {
        homeHeroSection.classList.remove('hidden');
        homeHeroSection.classList.add('flex');
    } else {
        homeHeroSection.classList.add('hidden');
        homeHeroSection.classList.remove('flex');
    }

    searchResultsView.classList.add('hidden');
    searchResultsView.classList.remove('flex');
    rowsContainer.classList.remove('hidden');
    rowsContainer.classList.add('flex');
    rowsContainer.innerHTML = '';

    // Inject rows fully
    for (let config of rowsConfigList) {
        const rowWrapper = document.createElement('div');
        rowWrapper.className = 'w-full flex flex-col gap-6 relative group';

        rowWrapper.innerHTML = `
            <div class="flex items-center justify-between px-12 pr-12 md:pr-16 w-full">
                <h2 class="text-white text-sm md:text-base tracking-[0.4em] uppercase font-bold drop-shadow-md border-l-[3px] border-netflix-red pl-4">
                    ${config.title}
                </h2>
                <button class="text-[10px] text-gray-400 hover:text-white uppercase tracking-[0.3em] font-bold flex items-center gap-2 transition-colors cursor-pointer group/btn" onclick="handleViewAll('${config.endpoint}', '${config.params || ''}', '${config.type}', '${config.title}')">
                    View All <i class="fas fa-chevron-right text-netflix-red group-hover/btn:translate-x-1 transition-transform"></i>
                </button>
            </div>
            <div class="relative w-full px-2">
                <button class="slider-arrow left-arrow absolute left-2 top-1/2 -translate-y-1/2 z-20 h-full w-12 bg-black/60 backdrop-blur-sm text-white opacity-0 group-hover:opacity-100 transition-opacity hover:bg-black/90 hover:text-netflix-red rounded-l flex items-center justify-center text-xl cursor-pointer">
                    <i class="fas fa-chevron-left"></i>
                </button>
                <div class="row-slider flex gap-[2px] overflow-x-auto overflow-y-hidden px-10 h-[350px] scroll-smooth hide-scrollbar w-full"></div>
                <button class="slider-arrow right-arrow absolute right-2 top-1/2 -translate-y-1/2 z-20 h-full w-12 bg-black/60 backdrop-blur-sm text-white opacity-0 group-hover:opacity-100 transition-opacity hover:bg-black/90 hover:text-netflix-red rounded-r flex items-center justify-center text-xl cursor-pointer">
                    <i class="fas fa-chevron-right"></i>
                </button>
            </div>
        `;

        rowsContainer.appendChild(rowWrapper);

        const items = await fetchEndpointData(config.endpoint, config.params || '', config.type);

        const sliderDiv = rowWrapper.querySelector('.row-slider');
        items.forEach((movie, idx) => {
            if (movie.poster) {
                sliderDiv.insertAdjacentHTML('beforeend', createRowCard(movie, idx));
            }
        });

        const leftArr = rowWrapper.querySelector('.left-arrow');
        const rightArr = rowWrapper.querySelector('.right-arrow');
        const SCROLL_AMOUNT = 800;

        leftArr.addEventListener('click', () => { sliderDiv.scrollLeft -= SCROLL_AMOUNT; });
        rightArr.addEventListener('click', () => { sliderDiv.scrollLeft += SCROLL_AMOUNT; });
    }
}

function createRowCard(movie, delayIndex = 0) {
    const genreNames = movie.genre_ids ? movie.genre_ids.map(id => GENRE_MAP[id]).filter(Boolean).slice(0, 3).join(' • ') : '';

    const currentRating = userRatings[movie.id] || 0;
    let starsHtml = '';
    for (let i = 1; i <= 5; i++) {
        const activeClass = i <= currentRating ? 'text-yellow-500 drop-shadow-[0_0_8px_rgba(234,179,8,0.8)]' : 'text-gray-500';
        starsHtml += `<i class="fas fa-star card-star hover:text-yellow-400 hover:scale-125 transition-all cursor-pointer ${activeClass}" data-val="${i}" data-id="${movie.id}"></i>`;
    }

    return `
        <div class="row-card group animate-fade-in" style="animation-delay: ${delayIndex * 0.05}s;">
            <img src="${movie.poster}" alt="${movie.title}" class="poster-img absolute inset-0 cursor-pointer" onclick="openHeroViewById(${movie.id})">
            
            <div class="absolute inset-x-0 bottom-0 top-1/2 bg-gradient-to-t from-dark-900/90 to-transparent pointer-events-none opacity-100 group-hover:opacity-0 transition-opacity duration-500 flex flex-col justify-end p-4 pb-6">
                <div class="flex items-center justify-center gap-1.5 text-white font-black text-sm tracking-widest drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)] w-full">
                    <i class="fas fa-star text-netflix-red text-xs drop-shadow-md"></i> ${movie.rating}
                </div>
            </div>
            
            <div class="absolute inset-x-0 bottom-0 top-1/2 bg-gradient-to-t from-dark-900 via-dark-900/90 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 flex flex-col justify-end p-6 pointer-events-none">
                <div class="translate-y-4 group-hover:translate-y-0 transition-transform duration-500 w-full pointer-events-auto">
                    <h3 class="text-white font-black text-xl mb-2 drop-shadow-xl truncate w-full cursor-pointer hover:text-netflix-red transition-colors inline-block" title="${movie.title}" onclick="openHeroViewById(${movie.id})">${movie.title}</h3>
                    
                    <div class="flex items-center gap-3 text-[10px] text-gray-300 font-bold mb-4 tracking-[0.2em] uppercase drop-shadow-md">
                        <span class="text-netflix-red">${movie.year}</span>
                        ${genreNames ? `<span class="text-gray-600">|</span><span class="truncate">${genreNames}</span>` : ''}
                    </div>
                    
                    <div class="flex items-center justify-between pointer-events-auto border-t border-white/10 pt-4">
                        <div class="flex items-center gap-2">
                            <div class="flex gap-1.5 text-xs card-star-container">
                                ${starsHtml}
                            </div>
                        </div>
                        <div class="flex items-center gap-1 text-white font-black text-sm tracking-widest drop-shadow-lg">
                            <i class="fas fa-star text-netflix-red text-xs"></i> ${movie.rating}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;
}

// --- Populating Home Hero Marquee Grid ---
async function initializeHeroGrid() {
    try {
        const url = `${BASE_URL}/movie/upcoming?api_key=${API_KEY}&language=en-US&page=1`;
        const res = await fetch(url);
        const data = await res.json();
        const baseItems = mapTMDBData(data.results, 'movie').filter(x => x.poster);

        // Quadruple items so we securely have enough verticality to scroll forever flawlessly
        const items = [...baseItems, ...baseItems, ...baseItems, ...baseItems];

        // Assign subsets to each distinct column 1 through 6
        for (let i = 1; i <= 6; i++) {
            const col = document.getElementById(`heroGridCol${i}`);
            if (!col) continue;

            // Offset each column so they don't look identically aligned side-by-side
            const offset = (i * 5) % items.length;
            const slice = items.slice(offset, offset + 10);

            const htmlStr = slice.map(m => `<img src="${m.poster}" class="hero-grid-poster">`).join('');

            // Double the final string down the DOM specifically so the CSS Marquee animation loops perfectly smoothly
            col.innerHTML = htmlStr + htmlStr + htmlStr;
        }

    } catch (e) { }
}

// --- Grid Display Flow (Search & View All & Filter) ---
async function handleViewAll(endpoint, params, type, title) {
    homeHeroSection.classList.add('hidden');
    homeHeroSection.classList.remove('flex');
    rowsContainer.classList.add('hidden');
    rowsContainer.classList.remove('flex');
    searchResultsView.classList.remove('hidden');
    searchResultsView.classList.add('flex');

    searchResultsTitle.textContent = title;
    searchGrid.innerHTML = '<div class="col-span-12 text-center text-gray-500 text-xs tracking-[0.3em] uppercase mt-12 mb-96">Loading Network Activity...</div>';

    try {
        const url = `${BASE_URL}${endpoint}?api_key=${API_KEY}&language=en-US${params}&page=1`;
        const res = await fetch(url);
        const data = await res.json();

        /* For standard view all or robust filters, allow fetching 30-40 elements manually by hitting page 2 if needed later, but sticking to 20 for instant grids */
        const items = mapTMDBData(data.results.slice(0, 20), type).filter(x => x.poster);

        searchGrid.innerHTML = '';
        if (items.length === 0) {
            searchGrid.innerHTML = '<div class="col-span-12 text-center text-gray-500 text-xs tracking-[0.3em] uppercase mt-12 mb-96">No content available for this selection.</div>';
            return;
        }

        items.forEach((movie, idx) => {
            searchGrid.insertAdjacentHTML('beforeend', createRowCard(movie, idx));
        });

    } catch (err) { }
}

async function handleSearch(query) {
    if (!query.trim()) {
        loadView(HOME_ROWS, true);
        return;
    }

    genreFilter.value = "";
    yearFilter.value = "";
    resetNavStyles();

    homeHeroSection.classList.add('hidden');
    homeHeroSection.classList.remove('flex');
    rowsContainer.classList.add('hidden');
    rowsContainer.classList.remove('flex');
    searchResultsView.classList.remove('hidden');
    searchResultsView.classList.add('flex');

    searchResultsTitle.textContent = "Search Results";
    searchGrid.innerHTML = '<div class="col-span-12 text-center text-gray-500 text-xs tracking-widest uppercase mt-12 mb-96">Searching Database Archive...</div>';

    try {
        const res = await fetch(`${BASE_URL}/search/multi?api_key=${API_KEY}&language=en-US&query=${encodeURIComponent(query)}&page=1`);
        const data = await res.json();

        const items = mapTMDBData(data.results.filter(x => x.media_type === 'movie' || x.media_type === 'tv').slice(0, 20), 'movie').filter(x => x.poster);

        searchGrid.innerHTML = '';
        if (items.length === 0) {
            searchGrid.innerHTML = '<div class="col-span-12 text-center text-gray-500 text-xs tracking-[0.3em] uppercase mt-12 mb-96">No matching titles found.</div>';
            return;
        }

        items.forEach((movie, idx) => {
            searchGrid.insertAdjacentHTML('beforeend', createRowCard(movie, idx));
        });

    } catch (err) { }
}

async function handleFilters() {
    const genre = genreFilter.value;
    const year = yearFilter.value;

    searchInput.value = '';

    if (!genre && !year) {
        setActiveNav('navHome');
        loadView(HOME_ROWS, true);
        return;
    }

    resetNavStyles();

    let endpoint = '/discover/movie';
    let params = '&sort_by=popularity.desc';

    if (genre) params += `&with_genres=${genre}`;

    if (year) {
        if (year.endsWith('s')) {
            const decade = parseInt(year.substring(0, 4));
            const start = `${decade}-01-01`;
            const end = `${decade + 9}-12-31`;
            params += `&primary_release_date.gte=${start}&primary_release_date.lte=${end}`;
        } else {
            params += `&primary_release_year=${year}`;
        }
    }

    let title = "Discover Movies";
    if (genre && year) title = `${yearFilter.options[yearFilter.selectedIndex].text} ${genreFilter.options[genreFilter.selectedIndex].text} Movies`;
    else if (genre) title = `${genreFilter.options[genreFilter.selectedIndex].text} Movies`;
    else if (year) title = `Movies From ${yearFilter.options[yearFilter.selectedIndex].text}`;

    handleViewAll(endpoint, params, 'movie', title);
}


// --- Full Hero Detail Integration ---
async function openHeroViewById(id) {
    const movie = allFetchedMoviesCache[id];
    if (!movie) return;

    document.body.classList.add('hero-active');

    mainScrollView.classList.add('opacity-0', 'scale-[0.98]', 'pointer-events-none');
    // REMOVED topHotbar manipulation so it stays permanently pinned 

    const posterEl = document.getElementById('heroPoster');
    posterEl.src = movie.poster;

    posterEl.classList.remove('scale-105');
    void posterEl.offsetWidth;
    posterEl.classList.add('scale-100');

    document.getElementById('heroTitle').textContent = movie.title;
    document.getElementById('heroYear').textContent = movie.year;

    document.getElementById('heroDesc').textContent = movie.description;

    document.getElementById('heroCast').textContent = "Loading...";
    fetchMovieCredits(movie.id, movie.type).then(cast => {
        document.getElementById('heroCast').textContent = cast;
    });

    document.getElementById('heroGenres').innerHTML = `<span class="border border-white/20 hover:border-white/60 transition-colors bg-white/5 backdrop-blur-sm px-6 py-2.5 rounded-full text-[10px] tracking-[0.3em] uppercase text-white shadow-xl">${movie.type === 'tv' ? 'TV Series' : 'Movie'}</span>`;

    const relatedSlider = document.getElementById('heroRelatedSlider');
    relatedSlider.innerHTML = ''; // clear previous
    fetch(`${BASE_URL}/${movie.type}/${movie.id}/recommendations?api_key=${API_KEY}&language=en-US&page=1`)
        .then(res => res.json())
        .then(data => {
            if (data.results && data.results.length > 0) {
                const items = mapTMDBData(data.results.slice(0, 15), movie.type).filter(x => x.poster);
                items.forEach((m, idx) => {
                    relatedSlider.insertAdjacentHTML('beforeend', createRowCard(m, idx));
                });
            }
        }).catch(err => console.error(err));

    updateHeroRatings(movie);

    heroView.classList.remove('opacity-0', 'pointer-events-none', 'translate-y-full');
    heroView.classList.add('opacity-100', 'pointer-events-auto', 'translate-y-0');

    const animatedElements = document.querySelectorAll('.animate-on-scroll');
    animatedElements.forEach(el => {
        el.classList.remove('opacity-100', 'translate-y-0');
        el.classList.add('opacity-0', 'translate-y-8');
    });

    setTimeout(triggerScrollAnimations, 600);
}

function closeHeroView() {
    document.body.classList.remove('hero-active');

    heroView.classList.add('opacity-0', 'pointer-events-none', 'translate-y-full');
    heroView.classList.remove('opacity-100', 'pointer-events-auto', 'translate-y-0');

    const posterEl = document.getElementById('heroPoster');
    posterEl.classList.remove('scale-100');
    posterEl.classList.add('scale-105');

    mainScrollView.classList.remove('opacity-0', 'scale-[0.98]', 'pointer-events-none');
    // REMOVED topHotbar manipulation so it stays permanently pinned 

    setTimeout(() => {
        heroView.scrollTo({ top: 0 });
    }, 700);
}

function updateHeroRatings(movie) {
    const initialUserRating = userRatings[movie.id] || 0;

    let displayRating = parseFloat(movie.rating);
    let votesCount = movie.votes;

    if (initialUserRating > 0) {
        votesCount++;
        displayRating = ((displayRating * movie.votes + initialUserRating) / votesCount).toFixed(1);
    }

    document.getElementById('heroRating').textContent = displayRating;
    document.getElementById('heroVotes').textContent = `${votesCount} Ratings`;

    const starsContainer = document.getElementById('heroInteractiveStars');
    starsContainer.innerHTML = [1, 2, 3, 4, 5].map(star => `
        <button class="hero-star-btn text-2xl lg:text-3xl focus:outline-none origin-center hover:scale-125 transition-transform ${star <= initialUserRating ? 'text-yellow-500 drop-shadow-[0_0_15px_rgba(234,179,8,0.9)]' : 'text-gray-600'}" data-value="${star}">
            <i class="fas fa-star"></i>
        </button>
    `).join('');

    const stars = starsContainer.querySelectorAll('.hero-star-btn');
    stars.forEach(star => {
        star.addEventListener('mouseenter', () => {
            const value = parseInt(star.dataset.value);
            stars.forEach(s => {
                if (parseInt(s.dataset.value) <= value) {
                    s.classList.add('text-yellow-400');
                    s.classList.remove('text-gray-600');
                } else {
                    s.classList.remove('text-yellow-400', 'text-yellow-500', 'drop-shadow-[0_0_15px_rgba(234,179,8,0.9)]');
                    s.classList.add('text-gray-600');
                }
            });
        });

        star.addEventListener('mouseleave', () => {
            const currentRating = userRatings[movie.id] || 0;
            stars.forEach(s => {
                s.classList.remove('text-yellow-400');
                if (parseInt(s.dataset.value) <= currentRating) {
                    s.classList.add('text-yellow-500', 'drop-shadow-[0_0_15px_rgba(234,179,8,0.9)]');
                    s.classList.remove('text-gray-600');
                } else {
                    s.classList.remove('text-yellow-500', 'drop-shadow-[0_0_15px_rgba(234,179,8,0.9)]');
                    s.classList.add('text-gray-600');
                }
            });
        });

        star.addEventListener('click', (e) => {
            const value = parseInt(star.dataset.value);
            saveRating(movie.id, value);

            stars.forEach(s => {
                s.classList.remove('animate-pop');
                void s.offsetWidth;
                if (parseInt(s.dataset.value) <= value) {
                    s.classList.add('text-yellow-500', 'animate-pop', 'drop-shadow-[0_0_15px_rgba(234,179,8,0.9)]');
                    s.classList.remove('text-gray-600');
                } else {
                    s.classList.remove('text-yellow-500', 'drop-shadow-[0_0_15px_rgba(234,179,8,0.9)]');
                    s.classList.add('text-gray-600');
                }
            });

            const m = allFetchedMoviesCache[movie.id];
            const mRate = parseFloat(m.rating);
            const newTotalVotes = m.votes + 1;
            const newAvg = ((mRate * m.votes + value) / newTotalVotes).toFixed(1);

            document.getElementById('heroRating').textContent = newAvg;
            document.getElementById('heroVotes').textContent = `${newTotalVotes} RATINGS`;
        });
    });
}

function triggerScrollAnimations() {
    const animatedElements = document.querySelectorAll('.animate-on-scroll');
    animatedElements.forEach(el => {
        const rect = el.getBoundingClientRect();
        const isVisible = (rect.top <= window.innerHeight * 0.95);
        if (isVisible) {
            el.classList.add('opacity-100', 'translate-y-0');
            el.classList.remove('opacity-0', 'translate-y-8');
        }
    });
}

function openTrailerModal() {
    trailerModal.classList.add('modal-open');
    const playPromise = trailerVideo.play();
    if (playPromise !== undefined) {
        playPromise.catch(e => console.log("Autoplay issue"));
    }
}

function closeTrailerModal() {
    trailerModal.classList.remove('modal-open');
    trailerVideo.pause();
    setTimeout(() => { trailerVideo.currentTime = 0; }, 300);
}


// --- Side Navigation Logic ---
function resetNavStyles() {
    const items = document.querySelectorAll('.nav-item');
    items.forEach(item => {
        item.classList.remove('text-white', 'font-bold', 'nav-active', 'before:bg-netflix-red');
        item.classList.add('text-gray-500', 'font-semibold', 'before:bg-transparent');
    });
}

function setActiveNav(clickedId) {
    resetNavStyles();
    const activeItem = document.getElementById(clickedId);
    if (activeItem) {
        activeItem.classList.remove('text-gray-500', 'font-semibold', 'before:bg-transparent');
        activeItem.classList.add('text-white', 'font-bold', 'nav-active', 'before:bg-netflix-red');
    }

    // Reset filters when clicking typical lateral nav items
    genreFilter.value = "";
    yearFilter.value = "";
}

// --- Event Bindings ---
let searchTimeout;
searchInput.addEventListener('input', () => {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => handleSearch(searchInput.value), 500);
});

function handleNavClick(id, rowsConfig, isHome) {
    setActiveNav(id);

    // Explicitly reset Top Bar state tools
    searchInput.value = '';
    genreFilter.value = '';
    yearFilter.value = '';

    loadView(rowsConfig, isHome);

    // Close sidebar dynamically if on mobile viewport
    const sidebar = document.getElementById('sidebar');
    if (sidebar && !sidebar.classList.contains('-translate-x-full')) {
        sidebar.classList.add('-translate-x-full');
        sidebar.classList.remove('translate-x-0');
        document.body.classList.remove('overflow-hidden');
    }
}

document.getElementById('navHome').addEventListener('click', (e) => { e.preventDefault(); handleNavClick('navHome', HOME_ROWS, true); });
document.getElementById('navTvShows').addEventListener('click', (e) => { e.preventDefault(); handleNavClick('navTvShows', TV_ROWS, false); });
document.getElementById('navMovies').addEventListener('click', (e) => { e.preventDefault(); handleNavClick('navMovies', MOVIES_ROWS, false); });
document.getElementById('navAnime').addEventListener('click', (e) => { e.preventDefault(); handleNavClick('navAnime', ANIME_ROWS, false); });
document.getElementById('navUpcoming').addEventListener('click', (e) => { e.preventDefault(); handleNavClick('navUpcoming', [HOME_ROWS[4]], false); });

document.getElementById('closeSearchBtn').addEventListener('click', () => {
    searchResultsView.classList.add('hidden');
    searchResultsView.classList.remove('flex');

    // Explicitly reset Top Bar state tools
    searchInput.value = '';
    genreFilter.value = '';
    yearFilter.value = '';

    // Smoothly kick back to whichever sidebar path they were on prior
    const activeNav = document.querySelector('.nav-item.text-white');
    if (activeNav) {
        activeNav.click();
    } else {
        document.getElementById('navHome').click();
    }
});

genreFilter.addEventListener('change', handleFilters);
yearFilter.addEventListener('change', handleFilters);

// Global hover rating stars logic for row cards
document.addEventListener('mouseover', (e) => {
    if (e.target.classList.contains('card-star')) {
        const val = parseInt(e.target.dataset.val);
        const container = e.target.closest('.card-star-container');
        if (container) {
            const stars = container.querySelectorAll('.card-star');
            stars.forEach(s => {
                if (parseInt(s.dataset.val) <= val) {
                    s.classList.add('text-yellow-400');
                    s.classList.remove('text-gray-500');
                } else {
                    s.classList.remove('text-yellow-400', 'text-yellow-500', 'drop-shadow-[0_0_8px_rgba(234,179,8,0.8)]');
                    s.classList.add('text-gray-500');
                }
            });
        }
    }
});

document.addEventListener('mouseout', (e) => {
    if (e.target.classList.contains('card-star')) {
        const id = parseInt(e.target.dataset.id);
        const container = e.target.closest('.card-star-container');
        if (container) {
            const currentRating = userRatings[id] || 0;
            const stars = container.querySelectorAll('.card-star');
            stars.forEach(s => {
                s.classList.remove('text-yellow-400');
                if (parseInt(s.dataset.val) <= currentRating) {
                    s.classList.add('text-yellow-500', 'drop-shadow-[0_0_8px_rgba(234,179,8,0.8)]');
                    s.classList.remove('text-gray-500');
                } else {
                    s.classList.remove('text-yellow-500', 'drop-shadow-[0_0_8px_rgba(234,179,8,0.8)]');
                    s.classList.add('text-gray-500');
                }
            });
        }
    }
});

document.addEventListener('click', (e) => {
    if (e.target.classList.contains('card-star')) {
        e.stopPropagation(); // Prevent opening the hero modal

        const val = parseInt(e.target.dataset.val);
        const id = parseInt(e.target.dataset.id);
        saveRating(id, val);

        const container = e.target.closest('.card-star-container');
        if (container) {
            const stars = container.querySelectorAll('.card-star');
            stars.forEach(s => {
                if (parseInt(s.dataset.val) <= val) {
                    s.classList.add('text-yellow-500', 'drop-shadow-[0_0_8px_rgba(234,179,8,0.8)]', 'scale-110');
                    s.classList.remove('text-gray-500', 'scale-125');
                    setTimeout(() => s.classList.remove('scale-110'), 200);
                } else {
                    s.classList.remove('text-yellow-500', 'drop-shadow-[0_0_8px_rgba(234,179,8,0.8)]', 'scale-110', 'scale-125');
                    s.classList.add('text-gray-500');
                }
            });
        }
    }
});

backBtn.addEventListener('click', closeHeroView);

heroScrollRateBtn.addEventListener('click', () => {
    const ratingSection = document.getElementById('ratingSection');
    heroView.scrollTo({
        top: ratingSection.offsetTop - 100,
        behavior: 'smooth'
    });
});

heroView.addEventListener('scroll', triggerScrollAnimations);
heroWatchBtn.addEventListener('click', openTrailerModal);
closeTrailerBtn.addEventListener('click', closeTrailerModal);
trailerBackdrop.addEventListener('click', closeTrailerModal);

// Dynamic Header Hotbar effect logic
mainScrollView.addEventListener('scroll', () => {
    if (mainScrollView.scrollTop > 50) {
        topHotbar.classList.add('bg-dark-900/95', 'backdrop-blur-md', 'border-white/10', 'shadow-2xl');
        topHotbar.classList.remove('bg-transparent', 'border-transparent');
    } else {
        topHotbar.classList.remove('bg-dark-900/95', 'backdrop-blur-md', 'border-white/10', 'shadow-2xl');
        topHotbar.classList.add('bg-transparent', 'border-transparent');
    }
});

// Sync Hotbar effect with Hero scrolling too
heroView.addEventListener('scroll', () => {
    if (heroView.scrollTop > 50) {
        topHotbar.classList.add('bg-dark-900/95', 'backdrop-blur-md', 'border-white/10', 'shadow-2xl');
        topHotbar.classList.remove('bg-transparent', 'border-transparent');
    } else {
        topHotbar.classList.remove('bg-dark-900/95', 'backdrop-blur-md', 'border-white/10', 'shadow-2xl');
        topHotbar.classList.add('bg-transparent', 'border-transparent');
    }
});

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        if (trailerModal.classList.contains('modal-open')) {
            closeTrailerModal();
        } else if (!heroView.classList.contains('opacity-0')) {
            closeHeroView();
        }
    }
});

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
    initializeHeroGrid(); // populate marquee
    loadView(HOME_ROWS, true); // load initial home rows and show hero
});
