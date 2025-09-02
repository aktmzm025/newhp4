const express = require('express');
const mysql = require('mysql2');
const bcrypt = require('bcrypt');
const cors = require('cors');
const path = require('path');
const multer = require('multer');
const fs = require('fs');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3001;

// 미들웨어 설정
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 정적 파일 제공 설정
app.use(express.static(__dirname));
app.use('/media', express.static(path.join(__dirname, 'media')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// MySQL 연결 설정
const db = mysql.createConnection({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'testgame'
});

// 데이터베이스 연결 테스트
db.connect((err) => {
  if (err) {
    console.error('데이터베이스 연결 실패:', err);
    return;
  }
  console.log('MySQL 데이터베이스에 성공적으로 연결되었습니다.');
});

// 업로드 디렉토리 생성
const uploadDir = path.join(__dirname, 'uploads/media');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// 파일 업로드 설정
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const timestamp = Date.now();
    const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
    cb(null, `${timestamp}_${originalName}`);
  }
});

const upload = multer({ 
  storage: storage,
  limits: {
    fileSize: 50 * 1024 * 1024
  },
  fileFilter: function (req, file, cb) {
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'video/mp4', 'video/webm'];
    
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('허용되지 않는 파일 형식입니다.'));
    }
  }
});

// 기본 라우트
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// API 테스트 라우트
app.get('/api/test', (req, res) => {
  res.json({ message: 'API 테스트 성공!' });
});

// 데이터베이스 연결 테스트 API
app.get('/api/db-test', (req, res) => {
  db.query('SELECT 1 + 1 AS result', (err, results) => {
    if (err) {
      return res.status(500).json({ 
        error: '데이터베이스 쿼리 실패', 
        details: err.message 
      });
    }
    res.json({ 
      message: '데이터베이스 연결 성공!', 
      result: results[0].result 
    });
  });
});

// ===== 게임 관련 API =====

// 캐릭터 목록 조회 API
app.get('/api/characters', (req, res) => {
  db.query('SELECT * FROM CharacterDB', (err, results) => {
    if (err) {
      return res.status(500).json({ 
        error: '캐릭터 조회 실패', 
        details: err.message 
      });
    }
    res.json(results);
  });
});

// 몬스터 목록 조회 API (세션별)
app.get('/api/monsters/:session', (req, res) => {
  const { session } = req.params;
  const query = 'SELECT * FROM MonsterDB WHERE Session = ? AND Type = "Common"';
  
  db.query(query, [session], (err, results) => {
    if (err) {
      return res.status(500).json({ 
        error: '몬스터 조회 실패', 
        details: err.message 
      });
    }
    res.json(results);
  });
});

// 스킬 목록 조회 API
app.get('/api/skills', (req, res) => {
  db.query('SELECT * FROM SkillDB', (err, results) => {
    if (err) {
      return res.status(500).json({ 
        error: '스킬 조회 실패', 
        details: err.message 
      });
    }
    res.json(results);
  });
});

// ===== 사용자 관련 API =====

// 사용자 정보 조회 API
app.get('/api/users/:id', (req, res) => {
  const { id } = req.params;
  const query = 'SELECT ID, gold, Owned_SkinID FROM UserDB WHERE ID = ?';
  
  db.query(query, [id], (err, results) => {
    if (err) {
      return res.status(500).json({ 
        error: '사용자 조회 실패', 
        details: err.message 
      });
    }
    
    if (results.length === 0) {
      return res.status(404).json({ 
        error: '사용자를 찾을 수 없습니다' 
      });
    }
    
    res.json(results[0]);
  });
});

// 아이디 중복체크 API
app.post('/api/check-id', (req, res) => {
  const { id } = req.body;
  
  if (!id) {
    return res.status(400).json({ error: '아이디를 입력해주세요' });
  }

  const query = 'SELECT ID FROM UserDB WHERE ID = ?';
  db.query(query, [id], (err, results) => {
    if (err) {
      return res.status(500).json({ error: '서버 오류' });
    }
    
    res.json({ 
      available: results.length === 0,
      message: results.length === 0 ? '사용 가능한 아이디입니다' : '이미 사용 중인 아이디입니다'
    });
  });
});

// 닉네임 중복체크 API
app.post('/api/check-nickname', (req, res) => {
  const { nickname } = req.body;
  
  if (!nickname) {
    return res.status(400).json({ error: '닉네임을 입력해주세요' });
  }

  const query = 'SELECT nickname FROM UserDB WHERE nickname = ?';
  db.query(query, [nickname], (err, results) => {
    if (err) {
      return res.status(500).json({ error: '서버 오류' });
    }
    
    res.json({ 
      available: results.length === 0,
      message: results.length === 0 ? '사용 가능한 닉네임입니다' : '이미 사용 중인 닉네임입니다'
    });
  });
});

// 회원가입 API
app.post('/api/signup', async (req, res) => {
  const { id, nickname, email, password, birthDate, gender } = req.body;
  
  if (!id || !nickname || !email || !password) {
    return res.status(400).json({
      error: '필수 필드를 모두 입력해주세요',
      required: ['id', 'nickname', 'email', 'password']
    });
  }

  try {
    const checkIdQuery = 'SELECT ID FROM UserDB WHERE ID = ?';
    const checkNicknameQuery = 'SELECT nickname FROM UserDB WHERE nickname = ?';
    
    const [idResults, nicknameResults] = await Promise.all([
      new Promise((resolve, reject) => {
        db.query(checkIdQuery, [id], (err, results) => {
          if (err) reject(err);
          else resolve(results);
        });
      }),
      new Promise((resolve, reject) => {
        db.query(checkNicknameQuery, [nickname], (err, results) => {
          if (err) reject(err);
          else resolve(results);
        });
      })
    ]);

    if (idResults.length > 0) {
      return res.status(409).json({ error: '이미 존재하는 아이디입니다' });
    }
    
    if (nicknameResults.length > 0) {
      return res.status(409).json({ error: '이미 존재하는 닉네임입니다' });
    }

    try {
      const hashedPassword = await bcrypt.hash(password, 10);
      
      const insertUserQuery = `
        INSERT INTO UserDB (ID, nickname, email, Password, birth_date, gender, gold, Owned_SkinID) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `;
      const initialGold = 1000;
      const initialSkins = JSON.stringify(['SKIN_001']);
      
      db.query(insertUserQuery, [
        id, nickname, email, hashedPassword, 
        birthDate || null, gender || null, 
        initialGold, initialSkins
      ], (err, result) => {
        if (err) {
          console.error('UserDB 삽입 오류:', err);
          return res.status(500).json({
            error: '회원가입 실패',
            details: err.message
          });
        }

        const insertPlayerQuery = `
          INSERT INTO PlayerDB 
          (Player_ID, Using_Character, curr_hp, max_hp, atk, luck, WhereSession, WhereStage, EventAtk, EventCurrHp, EventMaxHp, Using_Skill, Own_Skill) 
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;
        
        const initialSkills = JSON.stringify(['SKILL_001', 'SKILL_002', 'SKILL_003', 'SKILL_004']);
        
        db.query(insertPlayerQuery, [
          id, '전사', 100, 100, 20, 8, 'Fire', 1, 0, 0, 0, initialSkills, initialSkills
        ], (err, playerResult) => {
          if (err) {
            console.error('PlayerDB 초기화 실패:', err);
          }

          res.status(201).json({
            message: '회원가입이 완료되었습니다',
            user: {
              id: id,
              nickname: nickname,
              email: email,
              gold: initialGold
            }
          });
        });
      });

    } catch (hashError) {
      res.status(500).json({
        error: '비밀번호 처리 실패',
        details: hashError.message
      });
    }

  } catch (error) {
    console.error('회원가입 오류:', error);
    res.status(500).json({
      error: '서버 오류',
      details: error.message
    });
  }
});

// 로그인 API
app.post('/api/login', (req, res) => {
  const { email, password } = req.body;
  
  if (!email || !password) {
    return res.status(400).json({
      error: '이메일과 비밀번호를 입력해주세요'
    });
  }

  const query = 'SELECT ID, nickname, email, Password, birth_date, gender, gold, Owned_SkinID, join_date FROM UserDB WHERE email = ?';
  
  db.query(query, [email], async (err, results) => {
    if (err) {
      console.error('로그인 쿼리 오류:', err);
      return res.status(500).json({
        error: '로그인 처리 실패',
        details: err.message
      });
    }

    if (results.length === 0) {
      return res.status(401).json({
        error: '존재하지 않는 이메일입니다'
      });
    }

    const user = results[0];

    try {
      const isValidPassword = await bcrypt.compare(password, user.Password);
      
      if (!isValidPassword) {
        return res.status(401).json({
          error: '비밀번호가 올바르지 않습니다'
        });
      }

      const playerQuery = 'SELECT * FROM PlayerDB WHERE Player_ID = ?';
      
      db.query(playerQuery, [user.ID], (err, playerResults) => {
        if (err) {
          console.error('플레이어 데이터 조회 실패:', err);
        }

        let ownedSkins = [];
        try {
          if (user.Owned_SkinID) {
            ownedSkins = JSON.parse(user.Owned_SkinID);
          }
        } catch (jsonError) {
          console.error('JSON 파싱 오류:', jsonError);
          ownedSkins = ['SKIN_001'];
        }

        res.json({
          message: '로그인 성공',
          user: {
            id: user.ID,
            nickname: user.nickname,
            email: user.email,
            birthDate: user.birth_date,
            gender: user.gender,
            joinDate: user.join_date,
            gold: user.gold,
            ownedSkins: ownedSkins,
            playerData: playerResults[0] || null
          }
        });
      });

    } catch (compareError) {
      console.error('비밀번호 비교 오류:', compareError);
      res.status(500).json({
        error: '비밀번호 확인 실패',
        details: compareError.message
      });
    }
  });
});

// ===== 커뮤니티 API =====

// 게시글 목록 조회 API
app.get('/api/posts', (req, res) => {
  const { category, page = 1, limit = 10 } = req.query;
  const offset = (page - 1) * limit;
  
  let query = `
    SELECT p.*, u.nickname 
    FROM Posts p 
    JOIN UserDB u ON p.user_id = u.ID 
    WHERE p.is_deleted = FALSE
  `;
  let queryParams = [];

  if (category && category !== '전체') {
    query += ` AND p.category = ?`;
    queryParams.push(category);
  }

  query += ` ORDER BY p.created_at DESC LIMIT ? OFFSET ?`;
  queryParams.push(parseInt(limit), parseInt(offset));

  db.query(query, queryParams, (err, results) => {
    if (err) {
      return res.status(500).json({ 
        error: '게시글 조회 실패', 
        details: err.message 
      });
    }
    res.json(results);
  });
});

// 게시글 작성 API
app.post('/api/posts', (req, res) => {
  const { user_id, category, title, content } = req.body;
  
  if (!user_id || !category || !title || !content) {
    return res.status(400).json({
      error: '필수 필드를 모두 입력해주세요',
      required: ['user_id', 'category', 'title', 'content']
    });
  }

  const query = `
    INSERT INTO Posts (user_id, category, title, content) 
    VALUES (?, ?, ?, ?)
  `;
  
  db.query(query, [user_id, category, title, content], (err, result) => {
    if (err) {
      console.error('게시글 작성 오류:', err);
      return res.status(500).json({
        error: '게시글 작성 실패',
        details: err.message
      });
    }

    res.status(201).json({
      message: '게시글이 작성되었습니다',
      post_id: result.insertId
    });
  });
});

// 특정 게시글 조회 API
app.get('/api/posts/:id', (req, res) => {
  const { id } = req.params;
  
  const query = `
    SELECT p.*, u.nickname 
    FROM Posts p 
    JOIN UserDB u ON p.user_id = u.ID 
    WHERE p.post_id = ? AND p.is_deleted = FALSE
  `;
  
  db.query(query, [id], (err, results) => {
    if (err) {
      return res.status(500).json({ 
        error: '게시글 조회 실패', 
        details: err.message 
      });
    }
    
    if (results.length === 0) {
      return res.status(404).json({ 
        error: '게시글을 찾을 수 없습니다' 
      });
    }

    // 조회수 증가
    const updateViewsQuery = 'UPDATE Posts SET views = views + 1 WHERE post_id = ?';
    db.query(updateViewsQuery, [id], (updateErr) => {
      if (updateErr) {
        console.error('조회수 업데이트 오류:', updateErr);
      }
    });
    
    res.json(results[0]);
  });
});

// ===== 미디어 API 엔드포인트 =====

// 미디어 카테고리 목록 조회
app.get('/api/media/categories', (req, res) => {
  const query = 'SELECT * FROM MediaCategories ORDER BY category_id';
  
  db.query(query, (err, results) => {
    if (err) {
      return res.status(500).json({ 
        error: '카테고리 조회 실패', 
        details: err.message 
      });
    }
    res.json(results);
  });
});

// 미디어 아이템 목록 조회
app.get('/api/media/items', (req, res) => {
  const { category, featured, limit = 20, offset = 0 } = req.query;
  
  const categoryMapping = {
    'screenshots': 'screenshots',
    'videos': 'videos', 
    'artwork': 'artwork',
    'wallpapers': 'wallpapers'
  };
  
  let query = `
    SELECT mi.*, mc.category_name, mc.category_code
    FROM MediaItems mi 
    JOIN MediaCategories mc ON mi.category_id = mc.category_id 
    WHERE mi.is_published = TRUE
  `;
  let queryParams = [];

  if (category && categoryMapping[category]) {
    query += ` AND mc.category_code = ?`;
    queryParams.push(categoryMapping[category]);
  }

  if (featured === 'true') {
    query += ` AND mi.is_featured = TRUE`;
  }

  query += ` ORDER BY mi.upload_date DESC, mi.created_at DESC LIMIT ? OFFSET ?`;
  queryParams.push(parseInt(limit), parseInt(offset));

  db.query(query, queryParams, (err, results) => {
    if (err) {
      console.error('미디어 아이템 조회 오류:', err);
      return res.status(500).json({ 
        error: '미디어 아이템 조회 실패', 
        details: err.message 
      });
    }
    
    const processedResults = results.map(item => {
      try {
        item.tags = item.tags ? JSON.parse(item.tags) : [];
      } catch (e) {
        item.tags = [];
      }
      
      if (item.file_path) {
        item.file_url = `/uploads/media/${item.file_name}`;
      }
      
      if (item.thumbnail_path) {
        item.thumbnail_url = `/uploads/media/${item.thumbnail_path.split('/').pop()}`;
      }
      
      return item;
    });

    console.log(`미디어 아이템 조회 성공: ${processedResults.length}개`);
    res.json(processedResults);
  });
});

// 특정 미디어 아이템 상세 조회
app.get('/api/media/items/:id', (req, res) => {
  const { id } = req.params;
  
  const query = `
    SELECT mi.*, mc.category_name, mc.category_code
    FROM MediaItems mi 
    JOIN MediaCategories mc ON mi.category_id = mc.category_id 
    WHERE mi.media_id = ? AND mi.is_published = TRUE
  `;
  
  db.query(query, [id], (err, results) => {
    if (err) {
      return res.status(500).json({ 
        error: '미디어 아이템 조회 실패', 
        details: err.message 
      });
    }
    
    if (results.length === 0) {
      return res.status(404).json({ 
        error: '미디어 아이템을 찾을 수 없습니다' 
      });
    }

    const item = results[0];
    try {
      item.tags = item.tags ? JSON.parse(item.tags) : [];
    } catch (e) {
      item.tags = [];
    }

    // 조회수 증가
    const updateViewsQuery = 'UPDATE MediaItems SET views = views + 1 WHERE media_id = ?';
    db.query(updateViewsQuery, [id], (updateErr) => {
      if (updateErr) {
        console.error('조회수 업데이트 오류:', updateErr);
      }
    });
    
    res.json(item);
  });
});

// 미디어 좋아요 토글
app.post('/api/media/items/:id/like', (req, res) => {
  const { id } = req.params;
  const { user_id } = req.body;
  
  if (!user_id) {
    return res.status(400).json({ error: '사용자 ID가 필요합니다' });
  }

  const checkQuery = 'SELECT * FROM MediaLikes WHERE user_id = ? AND media_id = ?';
  
  db.query(checkQuery, [user_id, id], (err, results) => {
    if (err) {
      return res.status(500).json({ 
        error: '좋아요 확인 실패', 
        details: err.message 
      });
    }

    if (results.length > 0) {
      // 좋아요 취소
      const deleteQuery = 'DELETE FROM MediaLikes WHERE user_id = ? AND media_id = ?';
      const updateQuery = 'UPDATE MediaItems SET likes = likes - 1 WHERE media_id = ?';
      
      db.query(deleteQuery, [user_id, id], (deleteErr) => {
        if (deleteErr) {
          return res.status(500).json({ 
            error: '좋아요 취소 실패', 
            details: deleteErr.message 
          });
        }

        db.query(updateQuery, [id], (updateErr) => {
          if (updateErr) {
            console.error('좋아요 수 업데이트 오류:', updateErr);
          }
          res.json({ message: '좋아요가 취소되었습니다', liked: false });
        });
      });
    } else {
      // 좋아요 추가
      const insertQuery = 'INSERT INTO MediaLikes (user_id, media_id) VALUES (?, ?)';
      const updateQuery = 'UPDATE MediaItems SET likes = likes + 1 WHERE media_id = ?';
      
      db.query(insertQuery, [user_id, id], (insertErr) => {
        if (insertErr) {
          return res.status(500).json({ 
            error: '좋아요 추가 실패', 
            details: insertErr.message 
          });
        }

        db.query(updateQuery, [id], (updateErr) => {
          if (updateErr) {
            console.error('좋아요 수 업데이트 오류:', updateErr);
          }
          res.json({ message: '좋아요가 추가되었습니다', liked: true });
        });
      });
    }
  });
});

// 미디어 다운로드
app.get('/api/media/download/:id', (req, res) => {
  const { id } = req.params;
  const { user_id } = req.query;
  const ip_address = req.ip || req.connection.remoteAddress;
  const user_agent = req.get('User-Agent');
  
  const query = 'SELECT file_path, file_name, mime_type FROM MediaItems WHERE media_id = ? AND is_published = TRUE';
  
  db.query(query, [id], (err, results) => {
    if (err) {
      console.error('파일 정보 조회 실패:', err);
      return res.status(500).json({ 
        error: '파일 정보 조회 실패', 
        details: err.message 
      });
    }
    
    if (results.length === 0) {
      return res.status(404).json({ 
        error: '파일을 찾을 수 없습니다' 
      });
    }

    const fileInfo = results[0];
    
    // 다운로드 로그 기록
    const logQuery = 'INSERT INTO MediaDownloads (media_id, user_id, ip_address, user_agent) VALUES (?, ?, ?, ?)';
    db.query(logQuery, [id, user_id || null, ip_address, user_agent], (logErr) => {
      if (logErr) {
        console.error('다운로드 로그 기록 오류:', logErr);
      }
    });

    // 다운로드 수 증가
    const updateQuery = 'UPDATE MediaItems SET downloads = downloads + 1 WHERE media_id = ?';
    db.query(updateQuery, [id], (updateErr) => {
      if (updateErr) {
        console.error('다운로드 수 업데이트 오류:', updateErr);
      }
    });

    // 실제 파일이 있는 경우 파일 전송, 없는 경우 시뮬레이션
    const filePath = path.join(uploadDir, fileInfo.file_name);
    
    if (fs.existsSync(filePath)) {
      res.download(filePath, fileInfo.file_name);
    } else {
      // 파일이 없는 경우 더미 응답
      res.json({
        message: '다운로드 시작',
        file_name: fileInfo.file_name,
        file_path: fileInfo.file_path,
        mime_type: fileInfo.mime_type,
        note: '실제 환경에서는 파일이 다운로드됩니다'
      });
    }
  });
});

// 미디어 댓글 목록 조회
app.get('/api/media/items/:id/comments', (req, res) => {
  const { id } = req.params;
  
  const query = `
    SELECT mc.*, u.nickname 
    FROM MediaComments mc 
    JOIN UserDB u ON mc.user_id = u.ID 
    WHERE mc.media_id = ? AND mc.is_deleted = FALSE 
    ORDER BY mc.created_at ASC
  `;
  
  db.query(query, [id], (err, results) => {
    if (err) {
      return res.status(500).json({ 
        error: '댓글 조회 실패', 
        details: err.message 
      });
    }
    res.json(results);
  });
});

// 미디어 댓글 작성
app.post('/api/media/items/:id/comments', (req, res) => {
  const { id } = req.params;
  const { user_id, content } = req.body;
  
  if (!user_id || !content) {
    return res.status(400).json({
      error: '사용자 ID와 댓글 내용이 필요합니다'
    });
  }

  const query = 'INSERT INTO MediaComments (media_id, user_id, content) VALUES (?, ?, ?)';
  
  db.query(query, [id, user_id, content], (err, result) => {
    if (err) {
      console.error('댓글 작성 오류:', err);
      return res.status(500).json({
        error: '댓글 작성 실패',
        details: err.message
      });
    }

    res.status(201).json({
      message: '댓글이 작성되었습니다',
      comment_id: result.insertId
    });
  });
});

// 미디어 파일 업로드 API
app.post('/api/media/upload', upload.single('media'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: '파일이 업로드되지 않았습니다.' });
  }

  const { category_id, title, description, tags = '[]' } = req.body;

  if (!category_id || !title || !description) {
    return res.status(400).json({
      error: '필수 정보가 누락되었습니다.',
      required: ['category_id', 'title', 'description']
    });
  }

  const file = req.file;
  const fileType = file.mimetype.startsWith('image/') ? 'image' : 'video';
  
  const insertQuery = `
    INSERT INTO MediaItems 
    (category_id, title, description, file_name, file_path, file_size, file_type, mime_type, upload_date, tags) 
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURDATE(), ?)
  `;

  db.query(insertQuery, [
    category_id,
    title,
    description,
    file.filename,
    file.path,
    file.size,
    fileType,
    file.mimetype,
    tags
  ], (err, result) => {
    if (err) {
      console.error('미디어 업로드 DB 저장 오류:', err);
      return res.status(500).json({
        error: '미디어 정보 저장 실패',
        details: err.message
      });
    }

    res.status(201).json({
      message: '미디어가 성공적으로 업로드되었습니다.',
      media_id: result.insertId,
      file_info: {
        original_name: file.originalname,
        saved_name: file.filename,
        size: file.size,
        type: fileType
      }
    });
  });
});

// 미디어 통계 조회
app.get('/api/media/stats', (req, res) => {
  const query = `
    SELECT 
      mc.category_name,
      mc.category_code,
      COUNT(mi.media_id) as item_count,
      COALESCE(AVG(mi.views), 0) as avg_views,
      COALESCE(SUM(mi.likes), 0) as total_likes,
      COALESCE(SUM(mi.downloads), 0) as total_downloads
    FROM MediaCategories mc
    LEFT JOIN MediaItems mi ON mc.category_id = mi.category_id AND mi.is_published = TRUE
    GROUP BY mc.category_id, mc.category_name, mc.category_code
    ORDER BY item_count DESC
  `;
  
  db.query(query, (err, results) => {
    if (err) {
      return res.status(500).json({ 
        error: '통계 조회 실패', 
        details: err.message 
      });
    }
    res.json(results);
  });
});

// 인기 미디어 아이템 조회
app.get('/api/media/popular', (req, res) => {
  const { limit = 6, category } = req.query;
  
  let query = `
    SELECT mi.*, mc.category_name, mc.category_code
    FROM MediaItems mi 
    JOIN MediaCategories mc ON mi.category_id = mc.category_id 
    WHERE mi.is_published = TRUE
  `;
  let queryParams = [];

  if (category) {
    query += ` AND mc.category_code = ?`;
    queryParams.push(category);
  }

  query += ` ORDER BY (mi.views + mi.likes * 5 + mi.downloads * 3) DESC LIMIT ?`;
  queryParams.push(parseInt(limit));

  db.query(query, queryParams, (err, results) => {
    if (err) {
      return res.status(500).json({ 
        error: '인기 미디어 조회 실패', 
        details: err.message 
      });
    }
    
    const processedResults = results.map(item => {
      try {
        item.tags = item.tags ? JSON.parse(item.tags) : [];
      } catch (e) {
        item.tags = [];
      }
      return item;
    });

    res.json(processedResults);
  });
});

// 최신 미디어 아이템 조회
app.get('/api/media/latest', (req, res) => {
  const { limit = 8, category } = req.query;
  
  let query = `
    SELECT mi.*, mc.category_name, mc.category_code
    FROM MediaItems mi 
    JOIN MediaCategories mc ON mi.category_id = mc.category_id 
    WHERE mi.is_published = TRUE
  `;
  let queryParams = [];

  if (category) {
    query += ` AND mc.category_code = ?`;
    queryParams.push(category);
  }

  query += ` ORDER BY mi.upload_date DESC, mi.created_at DESC LIMIT ?`;
  queryParams.push(parseInt(limit));

  db.query(query, queryParams, (err, results) => {
    if (err) {
      return res.status(500).json({ 
        error: '최신 미디어 조회 실패', 
        details: err.message 
      });
    }
    
    const processedResults = results.map(item => {
      try {
        item.tags = item.tags ? JSON.parse(item.tags) : [];
      } catch (e) {
        item.tags = [];
      }
      return item;
    });

    res.json(processedResults);
  });
});

// ===== 고객센터 API =====

// 문의 작성 API
app.post('/api/inquiries', (req, res) => {
  console.log('받은 데이터:', req.body);
  
  const {
    type, email, title, content, gameInfo, userId, agreePrivacy,
    inquiry_type, user_email, game_info, user_id
  } = req.body;
  
  // 필드명 통합
  const finalData = {
    user_id: user_id || userId || null,
    user_email: user_email || email,
    inquiry_type: inquiry_type || type,
    title: title,
    content: content,
    game_info: game_info || gameInfo || ''
  };
  
  // 필수 필드 검증
  if (!finalData.user_email || !finalData.inquiry_type || !finalData.title || !finalData.content) {
    return res.status(400).json({
      error: '필수 필드를 모두 입력해주세요',
      required: ['user_email', 'inquiry_type', 'title', 'content'],
      received: Object.keys(req.body)
    });
  }
  
  // 개인정보 동의 확인
  if (!agreePrivacy) {
    return res.status(400).json({
      error: '개인정보 수집 및 이용에 동의해주세요'
    });
  }

  const query = `
    INSERT INTO Inquiries (user_id, user_email, inquiry_type, title, content, game_info) 
    VALUES (?, ?, ?, ?, ?, ?)
  `;
  
  db.query(query, [
    finalData.user_id, 
    finalData.user_email, 
    finalData.inquiry_type, 
    finalData.title, 
    finalData.content, 
    finalData.game_info
  ], (err, result) => {
    if (err) {
      console.error('문의 작성 오류:', err);
      return res.status(500).json({
        error: '문의 작성 실패',
        details: err.message
      });
    }

    res.status(201).json({
      message: '문의가 접수되었습니다',
      inquiry_id: result.insertId
    });
  });
});

// 사용자 문의 내역 조회 API
app.get('/api/inquiries/user/:userId', (req, res) => {
  const { userId } = req.params;
  
  const query = `
    SELECT inquiry_id, inquiry_type, title, content, game_info, status, response, response_date, created_at
    FROM Inquiries 
    WHERE user_id = ? 
    ORDER BY created_at DESC
  `;
  
  db.query(query, [userId], (err, results) => {
    if (err) {
      return res.status(500).json({ 
        error: '문의 내역 조회 실패', 
        details: err.message 
      });
    }
    
    const inquiries = results.map(inquiry => ({
      id: inquiry.inquiry_id,
      type: inquiry.inquiry_type,
      title: inquiry.title,
      content: inquiry.content,
      game_info: inquiry.game_info,
      status: inquiry.status,
      response: inquiry.response,
      response_date: inquiry.response_date,
      created_at: inquiry.created_at
    }));
    
    res.json(inquiries);
  });
});

// FAQ 조회 API
app.get('/api/faq', (req, res) => {
  const { category } = req.query;
  
  let query = 'SELECT * FROM FAQ WHERE is_active = TRUE';
  let queryParams = [];
  
  if (category) {
    query += ' AND category = ?';
    queryParams.push(category);
  }
  
  query += ' ORDER BY views DESC';
  
  db.query(query, queryParams, (err, results) => {
    if (err) {
      return res.status(500).json({ 
        error: 'FAQ 조회 실패', 
        details: err.message 
      });
    }
    res.json(results);
  });
});

// FAQ 조회수 증가 API
app.post('/api/faq/:id/view', (req, res) => {
  const { id } = req.params;
  
  const query = 'UPDATE FAQ SET views = views + 1 WHERE faq_id = ?';
  
  db.query(query, [id], (err, result) => {
    if (err) {
      return res.status(500).json({ 
        error: '조회수 업데이트 실패', 
        details: err.message 
      });
    }
    
    if (result.affectedRows === 0) {
      return res.status(404).json({
        error: '해당 FAQ를 찾을 수 없습니다'
      });
    }
    
    res.json({ message: '조회수가 업데이트되었습니다' });
  });
});

// ===== HTML 페이지 라우팅 =====

const htmlPages = [
  'game-info.html',
  'gacha-shop.html', 
  'community.html',
  'media.html',
  'customer-service.html',
  'login.html',
  'signup.html',
  'profile.html'
];

htmlPages.forEach(page => {
  app.get(`/${page.replace('.html', '')}`, (req, res) => {
    res.sendFile(path.join(__dirname, page));
  });
});

// 에러 처리 미들웨어
app.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: '파일 크기가 너무 큽니다. (최대 50MB)' });
    }
  }
  
  console.error('서버 오류:', error);
  res.status(500).json({ error: error.message });
});

// 404 에러 처리
app.use((req, res) => {
  res.status(404).sendFile(path.join(__dirname, 'index.html'));
});

// ===== 서버 시작 및 에러 핸들링 =====

app.listen(PORT, () => {
  console.log(`=================================`);
  console.log(`서버가 포트 ${PORT}에서 실행 중입니다.`);
  console.log(`http://localhost:${PORT} 에서 확인할 수 있습니다.`);
  console.log(`정적 파일 경로: ${__dirname}`);
  console.log(`미디어 업로드 경로: ${uploadDir}`);
  console.log(`=================================`);
});

// 에러 핸들링
process.on('uncaughtException', (err) => {
  console.error('처리되지 않은 예외:', err);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('처리되지 않은 Promise 거부:', reason);
  process.exit(1);
});