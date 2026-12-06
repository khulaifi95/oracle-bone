# static/data-local

Text that stays on this computer. Everything here except this file is ignored by git.

`npm run guanzhui -- <path to your PDF>` reads 錢鍾書《管錐編》第一冊 (三聯書店 2007) from your own copy and
writes `guanzhui/<part>.json`, one file per part (周易正義, 毛詩正義, 左傳正義, 史記會注考證). The app loads
the text from here when it is present, and shows each 則's title and keywords when it is not.

The book is in copyright and this repository is public: never commit these files or publish a build that
contains them.
