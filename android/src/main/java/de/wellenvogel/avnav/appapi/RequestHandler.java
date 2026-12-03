package de.wellenvogel.avnav.appapi;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.SystemClock;
import android.view.View;
import android.webkit.MimeTypeMap;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.UnsupportedEncodingException;
import java.net.InetAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import de.wellenvogel.avnav.charts.ChartHandler;
import de.wellenvogel.avnav.main.BuildConfig;
import de.wellenvogel.avnav.main.Constants;
import de.wellenvogel.avnav.main.R;
import de.wellenvogel.avnav.settings.AudioEditTextPreference;
import de.wellenvogel.avnav.util.AvnLog;
import de.wellenvogel.avnav.util.AvnUtil;
import de.wellenvogel.avnav.worker.Alarm;
import de.wellenvogel.avnav.worker.GpsService;
import de.wellenvogel.avnav.worker.IWorker;

/**
 * Created by andreas on 22.11.15.
 */
public class RequestHandler {
    //we have to use a valid http url instead of a file url for loading our page
    //otherwise we crash the renderer process with ol6 and chrome 86 in debug builds
    /*
    E/chromium: [ERROR:render_process_host_impl.cc(5148)] Terminating render process for bad Mojo message: Received bad user message: Non committable URL passed to BlobURLStore::Register
    E/chromium: [ERROR:bad_message.cc(26)] Terminating renderer for bad IPC message, reason 123
    E/DecorView: mWindow.mActivityCurrentConfig is null
    E/chromium: [ERROR:aw_browser_terminator.cc(123)] Renderer process (9537) crash detected (code -1).
    E/chromium: [ERROR:aw_browser_terminator.cc(89)] Render process (9537) kill (OOM or update) wasn't handed by all associated webviews, killing application.
     */
    public static final String INTERNAL_URL_PREFIX ="http://assets";
    public static final String ROOT_PATH="/viewer";
    public static final String NAVURL="/api";
    protected static final String NAVURL_COMPAT="/viewer/avnav_navi.php";
    GpsService service;
    private SharedPreferences preferences;
    private MimeTypeMap mime = MimeTypeMap.getSingleton();

    private ChartHandler chartHandler;
    private LayoutHandler layoutHandler;
    private SettingsHandler settingsHandler;
    private AddonHandler addonHandler;


    static final String LOGPRFX="AvNav:requestHandler";


    public static AvnUtil.ItemMap<Integer> typeHeadings= new AvnUtil.ItemMap<>(
            new AvnUtil.KeyValue<Integer>(Constants.TYPE_ROUTE, R.string.uploadRoute),
            new AvnUtil.KeyValue<Integer>(Constants.TYPE_CHART,R.string.uploadChart),
            new AvnUtil.KeyValue<Integer>(Constants.TYPE_IMAGE,R.string.uploadImage),
            new AvnUtil.KeyValue<Integer>(Constants.TYPE_USER,R.string.uploadUser),
            new AvnUtil.KeyValue<Integer>(Constants.TYPE_LAYOUT,R.string.uploadLayout),
            new AvnUtil.KeyValue<Integer>(Constants.TYPE_SETTINGS,R.string.uploadSettings),
            new AvnUtil.KeyValue<Integer>(Constants.TYPE_OVERLAY,R.string.uploadOverlay),
            new AvnUtil.KeyValue<Integer>(Constants.TYPE_TRACK,R.string.uploadTrack)
    );

    //directories below workdir
    public static AvnUtil.ItemMap<File> typeDirs= new AvnUtil.ItemMap<>(
            new AvnUtil.KeyValue<File>(Constants.TYPE_ROUTE,new File("routes")),
            new AvnUtil.KeyValue<File>(Constants.TYPE_CHART,new File("charts")),
            new AvnUtil.KeyValue<File>(Constants.TYPE_TRACK,new File("tracks")),
            new AvnUtil.KeyValue<File>(Constants.TYPE_LAYOUT,new File("layout")),
            new AvnUtil.KeyValue<File>(Constants.TYPE_SETTINGS,new File("settings")),
            new AvnUtil.KeyValue<File>(Constants.TYPE_USER,new File(new File("user"),"viewer")),
            new AvnUtil.KeyValue<File>(Constants.TYPE_IMAGE,new File(new File("user"),"images")),
            new AvnUtil.KeyValue<File>(Constants.TYPE_OVERLAY,new File("overlays")),
            new AvnUtil.KeyValue<File>(Constants.TYPE_PLUGINS,new File("plugins"))

    );

    static class ExportModulesRequestHandler implements INavRequestHandler{
        private final String pathPrefix;
        private final int plen;
        String prefix;
        String redirectUrl;
        ExportModulesRequestHandler(String prefix, String redirectUrl){
            this.prefix=prefix;
            this.redirectUrl=redirectUrl;
            this.pathPrefix=prefix+"/";
            this.plen=this.pathPrefix.length();
        }

        @Override
        public ExtendedWebResourceResponse handleDownload(String name, Uri uri) throws Exception {
            return null;
        }

        @Override
        public boolean handleUpload(PostVars postData, String name, boolean ignoreExisting, boolean completeName) throws Exception {
            return false;
        }

        @Override
        public JSONArray handleList(Uri uri, ServerInfo serverInfo) throws Exception {
            return null;
        }

        @Override
        public JSONObject handleInfo(String name, Uri uri, ServerInfo serverInfo) throws Exception {
            return null;
        }

        @Override
        public boolean handleDelete(String name, Uri uri) throws Exception {
            return false;
        }

        @Override
        public boolean handleRename(String oldName, String newName) throws Exception {
            return false;
        }

        @Override
        public JSONObject handleApiRequest(String command, Uri uri, PostVars postData, ServerInfo serverInfo) throws Exception {
            return null;
        }

        @Override
        public ExtendedWebResourceResponse handleDirectRequest(Uri uri, RequestHandler handler, String method, Map<String, String> headers) throws Exception {
            String path=uri.getPath();
            if (path == null) return null;
            if (path.startsWith("/")) path = path.substring(1);
            if (! path.startsWith(pathPrefix)) return null;
            path=path.substring(plen);
            Uri.Builder builder=new Uri.Builder();
            builder.scheme(uri.getScheme());
            builder.encodedAuthority(uri.getEncodedAuthority());
            builder.path(redirectUrl+"/"+path);
            builder.encodedQuery(uri.getEncodedQuery());
            builder.fragment(uri.getFragment());
            String location=builder.build().toString();
            String response="export * from \""+location+"\";"+
                    "export {default} from \""+location+"\";";
            ExtendedWebResourceResponse rt=new ExtendedWebResourceResponse(-1,"text/javascript",
                    "UTF-8",new ByteArrayInputStream(response.getBytes(StandardCharsets.UTF_8)));
            return rt;
        }

        @Override
        public String getPrefix() {
            return prefix;
        }

        @Override
        public String getType() {
            return null;
        }
    }

    static class AssetsRequestHandler implements INavRequestHandler{
        Context context;
        String prefix;
        String assetPath;
        private String pathPrefix;
        private int plen;
        AssetsRequestHandler(Context ctx,String prefix,String assetPath){
            this.assetPath=assetPath;
            this.prefix=prefix;
            this.context=ctx;
            this.pathPrefix=prefix+"/";
            this.plen=this.pathPrefix.length();
        }

        @Override
        public ExtendedWebResourceResponse handleDownload(String name, Uri uri) throws Exception {
            return null;
        }

        @Override
        public boolean handleUpload(PostVars postData, String name, boolean ignoreExisting, boolean completeName) throws Exception {
            return false;
        }

        @Override
        public JSONArray handleList(Uri uri, ServerInfo serverInfo) throws Exception {
            return null;
        }

        @Override
        public JSONObject handleInfo(String name, Uri uri, ServerInfo serverInfo) throws Exception {
            return null;
        }

        @Override
        public boolean handleDelete(String name, Uri uri) throws Exception {
            return false;
        }

        @Override
        public boolean handleRename(String oldName, String newName) throws Exception {
            return false;
        }

        @Override
        public JSONObject handleApiRequest(String command, Uri uri, PostVars postData, ServerInfo serverInfo) throws Exception {
            return null;
        }

        @Override
        public ExtendedWebResourceResponse handleDirectRequest(Uri uri, RequestHandler handler, String method, Map<String, String> headers) throws Exception {
            String path=uri.getPath();
            if (path == null) return null;
            if (path.startsWith("/")) path = path.substring(1);
            if (! path.startsWith(pathPrefix)) return null;
            path=path.substring(plen);
            String[] parts=path.split("//*");
            for (String part:parts){
                DirectoryRequestHandler.safeName(part,true);
            }
            ExtendedWebResourceResponse rt= new ExtendedWebResourceResponse(-1,mimeType(path),null,
                    context.getAssets().open(assetPath+"/"+path));
            rt.setDateHeader("last-modified",new Date(BuildConfig.TIMESTAMP));
            return rt;
        }

        @Override
        public String getPrefix() {
            return prefix;
        }

        @Override
        public String getType() {
            return null;
        }
    }

    public static class ServerInfo{
        public InetAddress address;
        public boolean listenAny=false;
        public String lastError=null;
        public String replaceHostInUrl(String url){
            if (address == null) return url;
            try {
                URI uri=new URI(url);
                if (uri.getScheme() != null && uri.getHost() != null) {
                    uri = new URI(uri.getScheme(), uri.getUserInfo(),
                            address.getHostAddress(), uri.getPort(), uri.getPath(),
                            uri.getQuery(), uri.getFragment());
                    return uri.toString();
                }
                else{
                    return url;
                }
            } catch (Exception e) {
                AvnLog.e("cannot replace invalid url "+url+": ",e);
            }
            return url;
        }
    }

    public static abstract class NavRequestHandlerBase implements INavRequestHandler{
        /**
         * list the items
         * @return a list of items
         * @param uri
         * @param serverInfo
         */
        public JSONObject handleListExtended(Uri uri, RequestHandler.ServerInfo serverInfo) throws Exception{
            return RequestHandler.getReturn(new AvnUtil.KeyValue("items",handleList(uri, serverInfo)));
        }

        @Override
        public JSONArray handleList(Uri uri, ServerInfo serverInfo) throws Exception {
            return new JSONArray();
        }
    }

    static interface LazyHandlerAccess{
        INavRequestHandler getHandler();
    }

    private HashMap<String,LazyHandlerAccess> handlerMap=new HashMap<>();
    private ArrayList<LazyHandlerAccess> prefixHandlers=new ArrayList<>();

    public static JSONObject getReturn(AvnUtil.KeyValue...data) throws JSONException {
        JSONObject rt=new JSONObject();
        Object error=null;
        for (AvnUtil.KeyValue kv : data){
            if ("error".equals(kv.key)) error=kv.value;
            else rt.put(kv.key,kv.value);
        }
        rt.put("status",error == null?"OK":error);
        return rt;
    }
    public static JSONObject getReturn(ArrayList<AvnUtil.KeyValue> data) throws JSONException {
        JSONObject rt=new JSONObject();
        Object error=null;
        for (AvnUtil.KeyValue kv : data){
            if ("error".equals(kv.key)) error=kv.value;
            else rt.put(kv.key,kv.value);
        }
        rt.put("status",error == null?"OK":error);
        return rt;
    }


    public static JSONObject getErrorReturn(String error, AvnUtil.KeyValue...data) throws JSONException {
        JSONObject rt=new JSONObject();
        rt.put("status",error == null?"OK":error);
        for (AvnUtil.KeyValue kv : data){
            if (!"error".equals(kv.key)) rt.put(kv.key,kv.value);
        }
        return rt;
    }

    public File getWorkDirFromType(String type) throws Exception {
        AvnUtil.KeyValue<File> subDir=typeDirs.get(type);
        if (subDir == null) throw new Exception("invalid type "+type);
        return new File(getWorkDir(),subDir.value.getPath());
    }

    public AddonHandler getAddonHandler(){
        return addonHandler;
    }
    public ChartHandler getChartHandler(){
        return chartHandler;
    }

    private void addHandler(INavRequestHandler handler){
        if (handler.getType() != null) {
            handlerMap.put(handler.getType(), new LazyHandlerAccess() {
                @Override
                public INavRequestHandler getHandler() {
                    return handler;
                }
            });
        }
        if (handler.getPrefix() != null){
            prefixHandlers.add(new LazyHandlerAccess() {
                @Override
                public INavRequestHandler getHandler() {
                    return handler;
                }
            });
        }
    }

    public RequestHandler(GpsService service){
        AvnLog.i(LOGPRFX,"Construct");
        this.service = service;
        addHandler(this.service);
        addHandler(new ExportModulesRequestHandler("modules","/viewer/modules"));
        this.chartHandler =new ChartHandler(service,this);
        addHandler(chartHandler);
        this.addonHandler= new AddonHandler(service,this);
        addHandler(addonHandler);
        layoutHandler=new LayoutHandler(service,  "viewer/layout",
                new File(getWorkDir(),typeDirs.get(Constants.TYPE_LAYOUT).value.getPath()));
        addHandler(layoutHandler);
        settingsHandler=new SettingsHandler(service,  "viewer/settings",
                new File(getWorkDir(),typeDirs.get(Constants.TYPE_SETTINGS).value.getPath()));
        addHandler(settingsHandler);
        try{
            final DirectoryRequestHandler userHandler=new UserDirectoryRequestHandler(this,service,
                    addonHandler);
            addHandler(userHandler);
        }catch (Exception e){
            AvnLog.e("unable to create user handler",e);
        }
        try {
            final DirectoryRequestHandler imageHandler=new DirectoryRequestHandler(Constants.TYPE_IMAGE,service,
                    getWorkDirFromType(Constants.TYPE_IMAGE), "user/images",null);
            addHandler(imageHandler);
        }catch(Exception e){
            AvnLog.e("unable to create images handler",e);
        }
        try {
            final DirectoryRequestHandler overlayHandler=new DirectoryRequestHandler(Constants.TYPE_OVERLAY,service,
                    getWorkDirFromType(Constants.TYPE_OVERLAY), "user/overlays",null);
            addHandler(overlayHandler);
        }catch(Exception e){
            AvnLog.e("unable to create images handler",e);
        }
        try {
            final IconRequestHandler iconHandler=new IconRequestHandler(Constants.TYPE_ICONS,service,
                     "viewer/icons");
            addHandler(iconHandler);
        }catch(Exception e){
            AvnLog.e("unable to create images handler",e);
        }
        List<IWorker> workers=service.getAllWorkers();
        for (IWorker w:workers){
            if (w instanceof INavRequestHandler){
                INavRequestHandler handler=(INavRequestHandler)w;
                addHandler(handler);
            }
        }
        //must be after the icon handler
        addHandler(new AssetsRequestHandler(service,"viewer","viewer"));
        AvnLog.i(LOGPRFX,"Construct done");
    }

    INavRequestHandler getHandler(String type){
        if (type == null) return null;
        LazyHandlerAccess access=handlerMap.get(type);
        if (access == null) return null;
        return access.getHandler();
    }
    public IPluginAware getPluginAwareHandler(String type){
        try{
            INavRequestHandler h=getHandler(type);
            return (IPluginAware) h;
        }catch (Exception ignored){}
        return null;
    }

    protected File getWorkDir(){
        return AvnUtil.getWorkDir(getSharedPreferences(), service);
    }
    GpsService getGpsService(){
        return service;
    }
    public synchronized  SharedPreferences getSharedPreferences(){
        if (preferences != null) return preferences;
        preferences=AvnUtil.getSharedPreferences(service);
        return preferences;
    }
    static class MimeMap extends HashMap<String,String >{
        public MimeMap(){
            super();
            put("js", "text/javascript");
            put("mjs", "text/javascript");
            put("cjs", "text/javascript");
        }
    }
    private static MimeMap ownMimeMap=new MimeMap();
    public static String mimeType(String fname){
        String ext=fname.replaceAll(".*\\.", "");
        String mimeType=MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
        if (mimeType == null) {
            mimeType=ownMimeMap.get(ext);
        }
        return mimeType;
    }

    public ExtendedWebResourceResponse handleRequest(View view, String url) throws Exception {
        return handleRequest(view,url,"GET", new HashMap<>());
    }


    /**
     * used for the internal requests from our WebView
     * @param view
     * @param url undecoded url
     * @return
     * @throws Exception
     */
    public ExtendedWebResourceResponse handleRequest(View view, String url,String method,Map<String,String> headers) throws Exception {
        Uri uri=null;
        try {
            uri = Uri.parse(url);
        }catch (Exception e){
            return null;
        }
        String path=uri.getPath();
        if (path == null) return null;
        if (url.startsWith(INTERNAL_URL_PREFIX)){
            try {
                ExtendedWebResourceResponse rt=null;
                if (path.startsWith(NAVURL) || path.startsWith(NAVURL_COMPAT)) {
                    rt= handleNavRequest(uri, null);
                }
                else {
                    rt = tryDirectRequest(uri, method, headers);
                }
                if (rt != null) {
                    rt.applyRangeHeader(headers.get(ExtendedWebResourceResponse.RANGE_HDR),true);
                    return rt;
                }
                throw new Exception("invalid path "+path);
            } catch (RequestException r){
                r.printStackTrace();
                throw r;
            } catch (Throwable e) {
                e.printStackTrace();
                throw new Exception("error processing "+url+": "+e.getLocalizedMessage());
            }
        }
        else {
            AvnLog.d("AvNav", "external request " + url);
            return null;
        }
    }

    public ExtendedWebResourceResponse tryDirectRequest(Uri uri,String method,Map<String,String>headers) throws Exception {
        String path=uri.getPath();
        if (path == null) return null;
        if (path.startsWith("/")) path=path.substring(1);
        INavRequestHandler handler=getPrefixHandler(path);
        if (handler != null){
            return handler.handleDirectRequest(uri,this, method,headers );
        }
        return null;
    }

    public String getStartPage(){
        InputStream input;
        String htmlPage=null;
        try {
            input = service.getAssets().open("viewer/avnav_viewer.html");

            int size = input.available();
            byte[] buffer = new byte[size];
            input.read(buffer);
            input.close();
            // byte buffer into a string
            htmlPage = new String(buffer);

        } catch (IOException e) {
            e.printStackTrace();
        }
        return htmlPage;
    }

    JSONObject handleUploadRequest(String type,Uri uri,PostVars postData) throws Exception{
        boolean  overwrite=AvnUtil.getFlagParameter(uri,"overwrite",false);
        String name=uri.getQueryParameter("name");
        boolean completeName=AvnUtil.getFlagParameter(uri,"completeName",false);
        INavRequestHandler handler=getHandler(type);
        if (handler != null){
            boolean success=handler.handleUpload(postData,name,overwrite , completeName);
            JSONObject rt=new JSONObject();
            if (success) {

                rt.put("status", "OK");
            }
            else{
                rt.put("status", "already exists");
            }
            return rt;
        }
        return null;
    }

    IWebSocketHandler getWebSocketHandler(String path){
        //for now limited to one handler
        //can be extended with the same pattern like for normal handlers
        if (path.startsWith("/"+ Constants.TYPE_REMOTE)){
            GpsService service=getGpsService();
            if (service != null) return service.getRemoteChannel();
            return null;
        }
        if (path.equals("/viewer/wstest")){
            return new IWebSocketHandler(){
                @Override
                public void onReceive(String msg, IWebSocket socket) {
                    try {
                        socket.send("reply: "+msg);
                    } catch (IOException e) {
                        e.printStackTrace();
                    }
                }

                @Override
                public void onConnect(IWebSocket socket) {
                    AvnLog.ifs("ws connect");
                    try {
                        socket.send("hello");
                    } catch (IOException e) {
                        e.printStackTrace();
                    }
                }

                @Override
                public void onClose(IWebSocket socket) {
                    AvnLog.dfs("ws close");
                }

                @Override
                public void onError(String error, IWebSocket socket) {
                    AvnLog.dfs("ws error %s",error);
                }
            };

        }
        return null;
    }
    static public class RequestException extends Exception{
        public int statusCode=500;
        public RequestException(String r,int code){
            super(r);
            statusCode=code;
        }
    }

    ExtendedWebResourceResponse handleNavRequest(Uri uri, PostVars postData) throws Exception{
        return handleNavRequest(uri,postData,null);
    }
    ExtendedWebResourceResponse handleNavRequest(Uri uri, PostVars postData,ServerInfo serverInfo) throws Exception {
        NavResponse resp= handleNavRequestInternal(uri,postData,serverInfo);
        if (resp == null) return null;
        return resp.getResponse();
    }
    static class NavResponse{
        private ExtendedWebResourceResponse response;
        private Object jsonResponse;
        NavResponse(Object o){jsonResponse=o;}
        NavResponse(ExtendedWebResourceResponse r){response=r;}
        ExtendedWebResourceResponse getResponse() throws UnsupportedEncodingException {
            if (response != null) return response;
            byte o[]=jsonResponse.toString().getBytes(StandardCharsets.UTF_8);
            long len=o.length;
            InputStream is = new ByteArrayInputStream(o);
            return new ExtendedWebResourceResponse(len,"application/json","UTF-8",is);
        }
        boolean isJson(){return jsonResponse != null;}
        Object getJson(){return jsonResponse;}
    }
    static class RType{
        public String type=null;
        public String command=null;
        public RType(String type, String command){
            this.type=type;
            this.command=command;
        }
        public RType(){}
        void setCommand(String command){
            if (command != null) this.command=command;
        }
        void setType(String type){
            if (type != null) this.type=type;
        }
        boolean compare(String type,String command){
            return type.equals(this.type) && command.equals(this.command);
        }
    }

    RType mapOldStyleRequest(String request,RType tc){
        RType rt=new RType(tc.type,tc.command);
        if (! "api".equals(request)) {
            if (Arrays.asList(new String[]{null, "gps", "self"}).contains(request)) {
                rt.type = Constants.TYPE_DECODER;
                rt.command = "gps";
                return rt;
            }
            if (Arrays.asList(new String[]{"ais", "nmeaStatus"}).contains(request)) {
                rt.type = Constants.TYPE_DECODER;
                rt.command = request;
                return rt;
            }
            if (Arrays.asList(new String[]{"status", "loglevel", "currentLogLevel"}).contains(request)) {
                rt.type = Constants.TYPE_CONFIG;
                rt.command = request;
                return rt;
            }
            if (Arrays.asList(new String[]{"download", "upload", "list", "delete"}).contains(request)) {
                rt.command = request;
                return rt;
            }
        }
        if ("listDir".equals(request) || "listDir".equals(rt.command)){
            rt.command="list";
            return rt;
        }
        return rt;
    }
    NavResponse handleNavRequestInternal(Uri uri, PostVars postData,ServerInfo serverInfo) throws Exception {
        long start=SystemClock.uptimeMillis();
        if (uri.getPath() == null) return null;
        String remain=uri.getPath();
        String request=null;
        RType typeAndCommand=new RType();
        if (remain != null) {
            if (remain.startsWith(NAVURL)) {
                remain = remain.substring(Math.min(remain.length(), NAVURL.length() + 1));
            }
            else if (remain.startsWith(NAVURL_COMPAT)){
                remain = remain.substring(Math.min(remain.length(), NAVURL_COMPAT.length() + 1));
            }
            else{
                RequestException e=new RequestException("invalid call to handleNavRequestInternal with url"+remain,500);
                AvnLog.e("",e);
                throw e;
            }
            String[] parts=remain.split("/");
            if (parts.length >= 2){
                typeAndCommand.setType(parts[0]);
                typeAndCommand.setCommand(parts[1]);
                request="api";
            }
        }
        String prequest=uri.getQueryParameter("request");
        if (prequest != null) request=prequest;
        typeAndCommand.setType(uri.getQueryParameter("type"));
        typeAndCommand.setCommand(uri.getQueryParameter("command"));
        typeAndCommand=mapOldStyleRequest(request,typeAndCommand);
        Object fout=null;
        InputStream is=null;
        int len=0;
        boolean handled=false;
        try{
            if ("info".equals(typeAndCommand.command)){
                String name=uri.getQueryParameter("name");
                INavRequestHandler handler=getHandler(typeAndCommand.type);
                if (handler != null){
                    handled=true;
                    JSONObject item=handler.handleInfo(name,uri,serverInfo);
                    if (item == null) fout=getErrorReturn("item "+name+" not found");
                    else  fout=getReturn(new AvnUtil.KeyValue<JSONObject>("item",item));
                }
            }
            else if ("list".equals(typeAndCommand.command)){
                String dirtype=typeAndCommand.type;
                INavRequestHandler handler=getHandler(dirtype);
                if (handler != null){
                    if (handler instanceof NavRequestHandlerBase){
                        handled=true;
                        fout=((NavRequestHandlerBase)handler).handleListExtended(uri,serverInfo);
                    }
                    else {
                        fout = getReturn(new AvnUtil.KeyValue<JSONArray>("items", handler.handleList(uri, serverInfo)));
                    }
                }

            }
            else if ("download".equals(typeAndCommand.command)){
                boolean setAttachment=true;
                String name=uri.getQueryParameter("name");
                String noattach=uri.getQueryParameter("noattach");
                if (noattach != null && noattach.equals("true")) setAttachment=false;
                ExtendedWebResourceResponse resp=null;
                INavRequestHandler handler=getHandler(typeAndCommand.type);
                if (handler != null){
                    handled=true;
                    try {
                        resp = handler.handleDownload(name, uri);
                    }catch (Exception e){
                        AvnLog.e("error in download request "+uri.getPath(),e);
                    }
                }
                if (!handled && typeAndCommand.type != null && typeAndCommand.type.equals("alarm") && name != null) {
                    AudioEditTextPreference.AudioInfo info=AudioEditTextPreference.getAudioInfoForAlarmName(name, service);
                    if (info != null){
                        AudioEditTextPreference.AudioStream stream=AudioEditTextPreference.getAlarmAudioStream(info, service);
                        if (stream == null){
                            AvnLog.e("unable to get audio stream for "+info.uri.toString());
                        }
                        else {
                            resp = new ExtendedWebResourceResponse((int) stream.len, "audio/mpeg", "", stream.stream);
                        }
                    }
                    else{
                        AvnLog.e("unable to get audio info for "+name);
                    }
                }
                if (resp == null) {
                    resp = new ExtendedWebResourceResponse(404,"file " + ((name != null) ? name : "<null>") + " not found");
                }
                else {
                    if (setAttachment) {
                        String value = "attachment";
                        String fn = uri.getQueryParameter("filename");
                        if (fn != null) {
                            value += "; filename=\"" + DirectoryRequestHandler.safeName(fn, false) + "\"";
                        }
                        resp.setHeader("Content-Disposition", value);
                    }
                }
                resp.setHeader("Content-Type",resp.getMimeType());
                return new NavResponse(resp);
            }
            else if ("delete".equals(typeAndCommand.command)) {
                String name = uri.getQueryParameter("name");
                INavRequestHandler handler=getHandler(typeAndCommand.type);
                if (handler != null){
                    handled=true;
                    try {
                        boolean deleteOk = handler.handleDelete(name, uri);
                        if (deleteOk) {
                            fout=getReturn();
                        } else {
                            fout=getErrorReturn("unable to delete");
                        }
                    }catch (Exception e){
                        fout=getErrorReturn("error deleting "+name+": "+e.getLocalizedMessage());
                    }
                }
            }
            else if ("rename".equals(typeAndCommand.command)){
                String name = AvnUtil.getMandatoryParameter(uri,"name");
                String newName= AvnUtil.getMandatoryParameter(uri,"newName");
                INavRequestHandler handler=getHandler(typeAndCommand.type);
                if (handler != null) {
                    handled = true;
                    try {
                        boolean rok = handler.handleRename(name, newName);
                        if (rok) {
                            fout = getReturn();
                        }
                        else fout = getErrorReturn("unable to rename");
                    } catch (Throwable t) {
                        fout = getErrorReturn(t.getMessage());
                    }
                }
            }
            else if ("alarm".equals(typeAndCommand.type)){
                handled=true;
                JSONObject o=null;
                String status=uri.getQueryParameter("status");
                if (status != null && ! status.isEmpty()){
                    JSONObject rt=new JSONObject();
                    if (getGpsService() != null) {
                        if (status.matches(".*all.*")) {
                            rt = getGpsService().getAlarStatusJson();
                        } else {
                            Map<String, Alarm> alarmStatus = getGpsService().getAlarmStatus();
                            String[] queryAlarms = status.split(",");
                            for (String alarm : queryAlarms) {
                                Alarm ao = alarmStatus.get(alarm);
                                if (ao != null) {
                                    rt.put(alarm, ao.toJson());
                                }
                            }
                        }
                    }
                    o=new JSONObject();
                    o.put("status","OK");
                    o.put("data",rt);
                }
                String stop=uri.getQueryParameter("stop");
                if (stop != null && ! stop.isEmpty()){
                    getGpsService().resetAlarm(stop);
                    o=new JSONObject();
                    o.put("status","OK");
                }
                if (o == null){
                    o=new JSONObject();
                    o.put("status","error");
                    o.put("info","unknown alarm command");
                }
                fout=o;
            }
            else if ("upload".equals(typeAndCommand.command)){
                try {
                    fout = handleUploadRequest(typeAndCommand.type, uri, postData);
                    if (fout != null) {
                        handled = true;
                    }
                }catch (Throwable t){
                    throw new RequestException(t.getMessage(),409);
                }
            }
            else {
                try {
                    String apiType = typeAndCommand.type;
                    if (typeAndCommand.command == null) {
                        throw new Exception("invalid api request " + apiType + " without command");
                    }
                    INavRequestHandler handler = getHandler(apiType);
                    if (handler == null)
                        throw new Exception("no handler for api request " + apiType);
                    handled = true;
                    JSONObject resp = handler.handleApiRequest(typeAndCommand.command, uri, postData, serverInfo);
                    if (resp == null) {
                        fout = getErrorReturn("api request returned null");
                    } else {
                        fout = resp;
                    }
                }catch(RequestException r){
                    throw r;
                }catch (Throwable t){
                    fout=getErrorReturn("exception: "+t.getLocalizedMessage());
                }

            }
            if (!handled){
                AvnLog.d(LOGPRFX,"unhandled nav request "+typeAndCommand.type);
            }
            long done=SystemClock.uptimeMillis();
            if ((done-start) > 3000){
                long dummy=done-start;
                dummy=dummy+1;
                AvnLog.d(LOGPRFX,"long navrequest "+typeAndCommand.type+" duration: "+dummy);
            }
            if (fout != null) return new NavResponse(fout);
            return new NavResponse(getErrorReturn("request not handled"));
        } catch (JSONException jse) {
            return new NavResponse(getErrorReturn(jse.getMessage()));
        } catch (RequestException r){
            AvnLog.e("exception for "+remain,r);
            throw r;
        } catch(Throwable t){
            AvnLog.e("exception for "+remain,t);
            throw new RequestException(t.getMessage(),500);
        }


    }


    public void cleanupTmpFiles(){
        for (AvnUtil.KeyValue<File> dir : typeDirs.values()){
            try {
                DirectoryRequestHandler.cleanupOldTmp(new File(getWorkDir(), dir.value.getPath()));
            }catch (Exception e){
                AvnLog.e("error cleaning up tmp files",e);
            }
        }
    }



    public INavRequestHandler getPrefixHandler(String url){
        if (url == null) return null;
        for (LazyHandlerAccess handler : prefixHandlers){
            if (handler.getHandler() == null || handler.getHandler().getPrefix() == null) continue;
            if (url.startsWith(handler.getHandler().getPrefix())) return handler.getHandler();
        }
        return null;
    }

    public Collection<INavRequestHandler> getAllPrefixHandlers(){
        ArrayList<INavRequestHandler> rt=new ArrayList<INavRequestHandler>();
        for (LazyHandlerAccess handler : prefixHandlers){
            if (handler.getHandler() == null ) continue;
            rt.add(handler.getHandler());
        }
        return rt;
    }




    public void stop(){
        ChartHandler ch=chartHandler;
        if (ch != null) ch.stop();
        chartHandler=null;
    }



}
